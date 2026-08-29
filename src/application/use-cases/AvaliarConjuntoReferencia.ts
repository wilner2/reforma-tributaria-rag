import type { Citacao } from '../../domain/entities/Citacao.js';
import type { ResultadoBusca } from '../../domain/entities/DocumentoIndexado.js';
import type { LimitesGrafo } from '../graph/estado.js';
import type { RespostaFinal } from './ResponderPergunta.js';

export interface CitacaoEsperada {
  norma: string;
  artigo: string;
  paragrafo?: string;
  inciso?: string;
  alinea?: string;
}

export interface ItemReferencia {
  id: string;
  categoria: string;
  pergunta: string;
  comSuporte: boolean;
  citacoesEsperadas: CitacaoEsperada[];
}

export interface ResultadoItemAvaliacao {
  id: string;
  categoria: string;
  comSuporte: boolean;
  /** `null` quando a pergunta não tinha suporte esperado (a métrica não se aplica). */
  fonteRecuperadaCorreta: boolean | null;
  citacaoCorreta: boolean | null;
  /** `null` quando nenhuma resposta chegou a ser gerada (fallback já veio da recuperação, ou erro). */
  groundingAprovadoSemRegeneracao: boolean | null;
  respostaIndevidamenteAssertiva: boolean;
  falhaSistema: boolean;
  resultado: RespostaFinal;
}

export interface MetricasAvaliacao {
  totalItens: number;
  /** Denominador de `recuperacaoDaFonteCorreta`/`precisaoDeCitacao` — perguntas com suporte esperado. */
  totalComSuporte: number;
  /** Denominador de `taxaDeGroundingAprovado` — perguntas em que uma resposta chegou a ser gerada. */
  totalRespostasGeradas: number;
  recuperacaoDaFonteCorreta: number;
  precisaoDeCitacao: number;
  taxaDeGroundingAprovado: number;
  respostasIndevidamenteAssertivas: number;
  falhasDeSistema: number;
}

export interface RelatorioAvaliacao {
  itens: ResultadoItemAvaliacao[];
  metricas: MetricasAvaliacao;
}

export interface ExecutorDePergunta {
  executar(pergunta: string, limites: LimitesGrafo): Promise<RespostaFinal>;
}

function chaveDispositivo(norma: string, artigo: string): string {
  return `${norma}::${artigo}`;
}

function bateComGabarito(esperadas: readonly CitacaoEsperada[], reais: readonly { norma: string; artigo: string }[]): boolean {
  const chavesReais = new Set(reais.map((real) => chaveDispositivo(real.norma, real.artigo)));
  return esperadas.some((esperada) => chavesReais.has(chaveDispositivo(esperada.norma, esperada.artigo)));
}

function citacoesComoChave(citacoes: readonly Citacao[]): { norma: string; artigo: string }[] {
  return citacoes.map((citacao) => ({ norma: citacao.norma, artigo: citacao.artigo }));
}

function documentosComoChave(documentos: readonly ResultadoBusca[]): { norma: string; artigo: string }[] {
  return documentos.map((documento) => ({ norma: documento.documento.norma, artigo: documento.documento.numeroArtigo }));
}

function avaliarItem(item: ItemReferencia, resultado: RespostaFinal): ResultadoItemAvaliacao {
  const falhaSistema = resultado.erro !== undefined;
  const respostaIndevidamenteAssertiva = !item.comSuporte && resultado.resposta !== undefined;

  const fonteRecuperadaCorreta = item.comSuporte
    ? bateComGabarito(item.citacoesEsperadas, documentosComoChave(resultado.documentosRecuperados))
    : null;

  const citacaoCorreta = item.comSuporte ? bateComGabarito(item.citacoesEsperadas, citacoesComoChave(resultado.citacoes)) : null;

  const groundingAprovadoSemRegeneracao =
    resultado.groundingAprovado === undefined ? null : resultado.groundingAprovado && resultado.regeneracoes === 0;

  return {
    id: item.id,
    categoria: item.categoria,
    comSuporte: item.comSuporte,
    fonteRecuperadaCorreta,
    citacaoCorreta,
    groundingAprovadoSemRegeneracao,
    respostaIndevidamenteAssertiva,
    falhaSistema,
    resultado,
  };
}

/** 0/0 conta como 100% — sem itens aplicáveis, não há nada para errar. Convenção documentada para
 * não confundir "sem oportunidade de falhar" com "falhou". */
function proporcao(numerador: number, denominador: number): number {
  return denominador === 0 ? 1 : numerador / denominador;
}

function calcularMetricas(itens: readonly ResultadoItemAvaliacao[]): MetricasAvaliacao {
  const comSuporte = itens.filter((item) => item.comSuporte);
  const comGrounding = itens.filter((item) => item.groundingAprovadoSemRegeneracao !== null);

  return {
    totalItens: itens.length,
    totalComSuporte: comSuporte.length,
    totalRespostasGeradas: comGrounding.length,
    recuperacaoDaFonteCorreta: proporcao(comSuporte.filter((item) => item.fonteRecuperadaCorreta).length, comSuporte.length),
    precisaoDeCitacao: proporcao(comSuporte.filter((item) => item.citacaoCorreta).length, comSuporte.length),
    taxaDeGroundingAprovado: proporcao(
      comGrounding.filter((item) => item.groundingAprovadoSemRegeneracao).length,
      comGrounding.length,
    ),
    respostasIndevidamenteAssertivas: itens.filter((item) => item.respostaIndevidamenteAssertiva).length,
    falhasDeSistema: itens.filter((item) => item.falhaSistema).length,
  };
}

/**
 * Executa o conjunto de referência (T-015) de ponta a ponta, sem intervenção manual, e mede as
 * métricas de `docs/business/06-metricas-sucesso.md`: recuperação da fonte correta (o chunk certo
 * apareceu entre os recuperados?) é medida separadamente de precisão de citação (a resposta final
 * citou o dispositivo certo?) — a fonte pode ter sido recuperada e mesmo assim não citada
 * corretamente, ou vice-versa não fazer sentido, mas são perguntas diferentes e a distinção ajuda
 * a diagnosticar se um problema é de recuperação ou de geração.
 */
export class AvaliarConjuntoReferenciaUseCase {
  public constructor(private readonly responderPergunta: ExecutorDePergunta) {}

  public async executar(itens: readonly ItemReferencia[], limites: LimitesGrafo): Promise<RelatorioAvaliacao> {
    const resultados: ResultadoItemAvaliacao[] = [];

    for (const item of itens) {
      const resultado = await this.responderPergunta.executar(item.pergunta, limites);
      resultados.push(avaliarItem(item, resultado));
    }

    return { itens: resultados, metricas: calcularMetricas(resultados) };
  }
}
