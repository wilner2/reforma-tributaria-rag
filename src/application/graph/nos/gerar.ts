import type { Citacao } from '../../../domain/entities/Citacao.js';
import type { ResultadoBusca } from '../../../domain/entities/DocumentoIndexado.js';
import type { ChatProvider } from '../../../domain/ports/ChatProvider.js';
import { formatarContexto } from './formatarContexto.js';

export interface ResultadoGeracao {
  suficiente: boolean;
  resposta: string;
  citacoes: Citacao[];
}

const MENSAGEM_SEM_CITACAO_VERIFICAVEL =
  'Não há evidência suficiente no corpus recuperado para responder com uma citação verificável.';

function construirPrompt(
  pergunta: string,
  resultados: readonly ResultadoBusca[],
  trechosNaoSuportadosAnteriores: readonly string[],
): string {
  const contexto = formatarContexto(resultados);
  const avisoRegeneracao =
    trechosNaoSuportadosAnteriores.length === 0
      ? ''
      : `\n\nUma resposta anterior continha as afirmações abaixo, que não puderam ser confirmadas ` +
        `nos trechos legais — não as repita, a menos que consiga amarrá-las a um trecho específico:\n` +
        trechosNaoSuportadosAnteriores.map((trecho) => `- ${trecho}`).join('\n');

  return (
    `Você responde perguntas sobre a Reforma Tributária brasileira (EC 132/2023, LC 214/2025) ` +
    `usando exclusivamente os trechos legais fornecidos abaixo — nunca complete com conhecimento ` +
    `próprio, nunca invente artigo, vigência, alíquota ou interpretação que não esteja no texto.\n\n` +
    `Para cada afirmação da resposta, cite a norma e o artigo (e parágrafo/inciso/alínea, quando ` +
    `identificável no trecho) de onde ela veio, em "citacoes". No campo "norma", copie EXATAMENTE ` +
    `o identificador mostrado antes de cada trecho abaixo (ex.: "lc214", "ec132") — nunca o nome ` +
    `por extenso da norma (não escreva "LC 214/2025" nem "Lei Complementar 214/2025"). No campo ` +
    `"artigo", copie exatamente o número mostrado (ex.: "411", "156-A").\n\n` +
    `Se os trechos fornecidos não bastarem para responder com precisão, defina "suficiente": false ` +
    `e explique em "resposta" que não há evidência suficiente no corpus — não tente aproximar uma ` +
    `resposta nesse caso.` +
    `${avisoRegeneracao}\n\n` +
    `Responda APENAS em JSON, no formato exato:\n` +
    `{"suficiente": boolean, "resposta": "...", "citacoes": [{"norma": "...", "artigo": "...", ` +
    `"paragrafo": "..." (opcional), "inciso": "..." (opcional), "alinea": "..." (opcional)}]}\n\n` +
    `Pergunta: ${pergunta}\n\nTrechos recuperados:\n${contexto}`
  );
}

/**
 * `null` (não exceção) quando a citação individual está malformada — na prática, modelos às
 * vezes quebram uma citação composta ("art. 411, parágrafo único") em dois itens da lista, um
 * deles só com `{"paragrafo": "único"}`, sem norma/artigo (achado real em validação e2e, T-018).
 * Uma citação malformada não deveria derrubar a resposta inteira: ela é só descartada, igual a
 * uma citação que não bate com o contexto (`validarCitacoes`) — o mesmo princípio de "não
 * confiar cegamente no que o modelo declara" já se aplica aqui.
 */
function interpretarCitacao(citacao: unknown): Citacao | null {
  if (typeof citacao !== 'object' || citacao === null) {
    return null;
  }

  const { norma, artigo, paragrafo, inciso, alinea } = citacao as Record<string, unknown>;
  if (typeof norma !== 'string' || typeof artigo !== 'string') {
    return null;
  }

  return {
    norma,
    artigo,
    paragrafo: typeof paragrafo === 'string' ? paragrafo : undefined,
    inciso: typeof inciso === 'string' ? inciso : undefined,
    alinea: typeof alinea === 'string' ? alinea : undefined,
  };
}

function interpretarResposta(respostaBruta: string): ResultadoGeracao {
  let json: unknown;
  try {
    json = JSON.parse(respostaBruta);
  } catch (causa) {
    throw new Error(`resposta de geração não é JSON válido: ${respostaBruta}`, { cause: causa });
  }

  if (typeof json !== 'object' || json === null) {
    throw new Error(`resposta de geração não é um objeto JSON: ${respostaBruta}`);
  }

  const { suficiente, resposta, citacoes } = json as Record<string, unknown>;
  if (typeof suficiente !== 'boolean' || typeof resposta !== 'string' || !Array.isArray(citacoes)) {
    throw new Error(
      `resposta de geração em formato inesperado (esperado {suficiente: boolean, resposta: string, citacoes: array}): ${respostaBruta}`,
    );
  }

  return {
    suficiente,
    resposta,
    citacoes: citacoes.map((citacao) => interpretarCitacao(citacao)).filter((citacao): citacao is Citacao => citacao !== null),
  };
}

/** Só mantém citações que correspondem a um documento de fato recuperado (mesma norma + artigo) —
 * uma citação que o modelo inventou e não bate com nada do contexto não é confiável (RN-01/RN-02),
 * mesmo que o JSON esteja bem formado. */
function validarCitacoes(citacoes: readonly Citacao[], resultados: readonly ResultadoBusca[]): Citacao[] {
  const disponiveis = new Set(resultados.map((resultado) => chaveDispositivo(resultado.documento.norma, resultado.documento.numeroArtigo)));
  return citacoes.filter((citacao) => disponiveis.has(chaveDispositivo(citacao.norma, citacao.artigo)));
}

function chaveDispositivo(norma: string, artigo: string): string {
  return `${norma}::${artigo}`;
}

export interface NoGeracao {
  executar(
    pergunta: string,
    resultados: readonly ResultadoBusca[],
    trechosNaoSuportadosAnteriores?: readonly string[],
  ): Promise<ResultadoGeracao>;
}

/**
 * Nó de geração: responde apenas com base no contexto recuperado, vinculando cada afirmação a
 * norma/artigo/dispositivo. Toda citação declarada pelo modelo é validada contra os documentos
 * efetivamente recuperados — uma citação para um artigo que não está no contexto é descartada, e
 * se nenhuma citação sobrar (nem o modelo nem nós conseguimos amarrar a resposta a uma fonte
 * real), o resultado vira insuficiência explícita em vez de uma resposta sem base verificável
 * (RF-09, RF-10, RF-11). `trechosNaoSuportadosAnteriores` (opcional) alimenta o prompt numa
 * regeneração após grounding reprovado (T-012), para o modelo não repetir a mesma afirmação sem
 * respaldo.
 */
export class GerarNode implements NoGeracao {
  public constructor(private readonly chatProvider: ChatProvider) {}

  public async executar(
    pergunta: string,
    resultados: readonly ResultadoBusca[],
    trechosNaoSuportadosAnteriores: readonly string[] = [],
  ): Promise<ResultadoGeracao> {
    const prompt = construirPrompt(pergunta, resultados, trechosNaoSuportadosAnteriores);
    const respostaBruta = await this.chatProvider.chat(prompt, 'json');
    const interpretada = interpretarResposta(respostaBruta);

    const citacoesValidadas = validarCitacoes(interpretada.citacoes, resultados);
    if (citacoesValidadas.length === 0) {
      return { suficiente: false, resposta: MENSAGEM_SEM_CITACAO_VERIFICAVEL, citacoes: [] };
    }

    return { suficiente: interpretada.suficiente, resposta: interpretada.resposta, citacoes: citacoesValidadas };
  }
}
