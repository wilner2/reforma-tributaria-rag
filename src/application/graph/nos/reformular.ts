import type { ChatProvider } from '../../../domain/ports/ChatProvider.js';

function construirPrompt(perguntaOriginal: string, tentativasAnteriores: readonly string[]): string {
  const historico =
    tentativasAnteriores.length === 0
      ? ''
      : `\n\nFormulações já tentadas, que não trouxeram resultado suficiente (não repita nenhuma delas):\n${tentativasAnteriores
          .map((tentativa, indice) => `${indice + 1}. ${tentativa}`)
          .join('\n')}`;

  return (
    `Você reformula perguntas para melhorar a busca num acervo com o texto da EC 132/2023 e da ` +
    `LC 214/2025 (Reforma Tributária brasileira — IBS, CBS, Imposto Seletivo). ` +
    `Reescreva a pergunta abaixo usando terminologia jurídica dessas normas, mantendo a mesma ` +
    `intenção. Responda APENAS com a pergunta reformulada, sem explicação e sem tentar respondê-la.` +
    `${historico}\n\nPergunta original: ${perguntaOriginal}`
  );
}

export interface NoReformulacao {
  executar(perguntaOriginal: string, tentativasAnteriores: readonly string[]): Promise<string>;
}

/** Nó de reformulação: pede ao modelo uma nova formulação da pergunta original, evitando repetir
 * tentativas anteriores que já se mostraram insuficientes. Nunca responde à pergunta em si (RN-01
 * — o modelo só é usado aqui para reformular, a resposta final vem de contexto recuperado). */
export class ReformularNode implements NoReformulacao {
  public constructor(private readonly chatProvider: ChatProvider) {}

  public async executar(perguntaOriginal: string, tentativasAnteriores: readonly string[]): Promise<string> {
    const prompt = construirPrompt(perguntaOriginal, tentativasAnteriores);
    const resposta = await this.chatProvider.chat(prompt);
    return resposta.trim();
  }
}
