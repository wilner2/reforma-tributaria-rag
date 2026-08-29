import type { ResultadoBusca } from '../../../domain/entities/DocumentoIndexado.js';
import type { ChatProvider } from '../../../domain/ports/ChatProvider.js';
import type { AvaliacaoRelevancia } from '../estado.js';
import { formatarContexto } from './formatarContexto.js';

function construirPrompt(pergunta: string, resultados: readonly ResultadoBusca[]): string {
  const contexto = formatarContexto(resultados);

  return (
    `Você avalia se os trechos legais recuperados abaixo bastam para responder à pergunta com ` +
    `precisão, citando apenas o que está escrito neles — sem completar com conhecimento próprio.\n\n` +
    `Considere SUFICIENTE quando pelo menos um trecho contém a resposta central da pergunta, ` +
    `mesmo que não cubra todos os detalhes possíveis, e mesmo que a resposta seja negativa. ` +
    `Exemplos: pergunta "quem fiscaliza X?" e um trecho diz "compete a Y fiscalizar X" — suficiente, ` +
    `mesmo sem mencionar prazos ou outros detalhes que a pergunta não pediu. Pergunta "é permitido ` +
    `X?" e um trecho diz "é vedado X" — também suficiente: "não, é vedado" é uma resposta completa, ` +
    `não uma lacuna.\n\n` +
    `Considere INSUFICIENTE somente quando nenhum trecho contém a informação central pedida — ` +
    `ex.: a pergunta pede um número/data/percentual específico e nenhum trecho traz esse valor, ` +
    `ou a pergunta é sobre um assunto que os trechos simplesmente não tratam.\n\n` +
    `Responda APENAS em JSON, no formato exato {"suficiente": true ou false, "motivo": "..."}. ` +
    `O motivo deve ser objetivo (uma frase).\n\n` +
    `Pergunta: ${pergunta}\n\nTrechos recuperados:\n${contexto}`
  );
}

function interpretarResposta(respostaBruta: string): AvaliacaoRelevancia {
  let json: unknown;
  try {
    json = JSON.parse(respostaBruta);
  } catch (causa) {
    throw new Error(`resposta de avaliação de relevância não é JSON válido: ${respostaBruta}`, { cause: causa });
  }

  if (typeof json !== 'object' || json === null) {
    throw new Error(`resposta de avaliação de relevância não é um objeto JSON: ${respostaBruta}`);
  }

  const { suficiente, motivo } = json as Record<string, unknown>;
  if (typeof suficiente !== 'boolean' || typeof motivo !== 'string') {
    throw new Error(
      `resposta de avaliação de relevância em formato inesperado (esperado {suficiente: boolean, motivo: string}): ${respostaBruta}`,
    );
  }

  return { suficiente, motivo };
}

export interface NoAvaliacaoRelevancia {
  executar(pergunta: string, resultados: readonly ResultadoBusca[]): Promise<AvaliacaoRelevancia>;
}

/** Nó de avaliação de relevância: pede ao modelo um julgamento estruturado (JSON) sobre se os
 * documentos recuperados bastam para responder com precisão, com o motivo sempre explícito. */
export class AvaliarRelevanciaNode implements NoAvaliacaoRelevancia {
  public constructor(private readonly chatProvider: ChatProvider) {}

  public async executar(pergunta: string, resultados: readonly ResultadoBusca[]): Promise<AvaliacaoRelevancia> {
    const prompt = construirPrompt(pergunta, resultados);
    const respostaBruta = await this.chatProvider.chat(prompt, 'json');
    return interpretarResposta(respostaBruta);
  }
}
