import type { ResultadoBusca } from '../../../domain/entities/DocumentoIndexado.js';
import type { ChatProvider } from '../../../domain/ports/ChatProvider.js';
import { formatarContexto } from './formatarContexto.js';

export interface ResultadoGrounding {
  suportado: boolean;
  trechosNaoSuportados: string[];
}

function construirPrompt(resposta: string, resultados: readonly ResultadoBusca[]): string {
  const contexto = formatarContexto(resultados);

  return (
    `Você verifica se uma resposta é fiel aos trechos legais que a embasam — não use conhecimento ` +
    `próprio para validar, só o que está escrito nos trechos abaixo. Aponte qualquer afirmação da ` +
    `resposta (fato, número, prazo, interpretação) que não encontra respaldo direto no texto dos ` +
    `trechos, mesmo que pareça plausível.\n\n` +
    `Responda APENAS em JSON, no formato exato:\n` +
    `{"suportado": boolean, "trechosNaoSuportados": ["trecho da resposta sem respaldo", ...]}\n` +
    `Se tudo estiver suportado, "trechosNaoSuportados" deve ser uma lista vazia.\n\n` +
    `Resposta a verificar: ${resposta}\n\nTrechos legais recuperados:\n${contexto}`
  );
}

function interpretarResposta(respostaBruta: string): ResultadoGrounding {
  let json: unknown;
  try {
    json = JSON.parse(respostaBruta);
  } catch (causa) {
    throw new Error(`resposta de verificação de grounding não é JSON válido: ${respostaBruta}`, { cause: causa });
  }

  if (typeof json !== 'object' || json === null) {
    throw new Error(`resposta de verificação de grounding não é um objeto JSON: ${respostaBruta}`);
  }

  const { suportado, trechosNaoSuportados } = json as Record<string, unknown>;
  if (
    typeof suportado !== 'boolean' ||
    !Array.isArray(trechosNaoSuportados) ||
    !trechosNaoSuportados.every((trecho) => typeof trecho === 'string')
  ) {
    throw new Error(
      `resposta de verificação de grounding em formato inesperado (esperado {suportado: boolean, trechosNaoSuportados: string[]}): ${respostaBruta}`,
    );
  }

  return { suportado, trechosNaoSuportados: trechosNaoSuportados as string[] };
}

export interface NoVerificacaoGrounding {
  executar(resposta: string, resultados: readonly ResultadoBusca[]): Promise<ResultadoGrounding>;
}

/** Nó de verificação de grounding: checa se a resposta gerada é de fato suportada pelos trechos
 * recuperados, apontando quais afirmações não encontram respaldo — usado para decidir se a
 * resposta pode ser entregue ou se precisa regenerar (ver `GeracaoComGrounding`). */
export class VerificarGroundingNode implements NoVerificacaoGrounding {
  public constructor(private readonly chatProvider: ChatProvider) {}

  public async executar(resposta: string, resultados: readonly ResultadoBusca[]): Promise<ResultadoGrounding> {
    const prompt = construirPrompt(resposta, resultados);
    const respostaBruta = await this.chatProvider.chat(prompt, 'json');
    return interpretarResposta(respostaBruta);
  }
}
