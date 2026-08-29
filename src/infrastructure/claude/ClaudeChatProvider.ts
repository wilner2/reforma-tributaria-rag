import Anthropic from '@anthropic-ai/sdk';
import type { ChatProvider } from '../../domain/ports/ChatProvider.js';
import {
  ClaudeAutenticacaoError,
  ClaudeIndisponivelError,
  ClaudeLimiteDeTaxaError,
  ClaudeModeloInvalidoError,
  ClaudeRespostaInvalidaError,
} from '../../domain/errors/ErrosClaude.js';

const MAX_TOKENS_RESPOSTA = 4096;

/** Claude ocasionalmente envolve o JSON pedido em cerca de código markdown mesmo quando
 * instruído a não fazer isso — remove antes de devolver, para não quebrar o `JSON.parse` de
 * quem consome (avaliarRelevancia, gerar, verificarGrounding não mudam por causa disso). */
function removerCercaDeCodigoMarkdown(texto: string): string {
  const cercado = texto.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return cercado ? cercado[1]!.trim() : texto.trim();
}

/**
 * Implementa o mesmo port `ChatProvider` que `OllamaChatProvider` implementava — nenhum nó do
 * grafo (reformular/avaliar/gerar/grounding) precisa saber ou mudar por causa da troca de
 * provedor de LLM. `apiKey` é opcional (deixa o SDK resolver `ANTHROPIC_API_KEY` do ambiente em
 * produção); passar um valor explícito só é útil em teste, para não depender de nenhuma
 * credencial real.
 */
export class ClaudeChatProvider implements ChatProvider {
  private readonly client: Anthropic;

  public constructor(
    private readonly model: string,
    apiKey?: string,
    fetchImpl: typeof fetch = fetch,
  ) {
    this.client = new Anthropic({ apiKey, fetch: fetchImpl });
  }

  public async chat(prompt: string, formato?: 'json'): Promise<string> {
    const mensagem =
      formato === 'json'
        ? `${prompt}\n\nResponda apenas com o JSON pedido — sem texto antes ou depois, sem cercas de código markdown.`
        : prompt;

    let resposta: Anthropic.Message;
    try {
      resposta = await this.client.messages.create({
        model: this.model,
        max_tokens: MAX_TOKENS_RESPOSTA,
        messages: [{ role: 'user', content: mensagem }],
      });
    } catch (causa) {
      if (causa instanceof Anthropic.AuthenticationError) throw new ClaudeAutenticacaoError(causa);
      if (causa instanceof Anthropic.RateLimitError) throw new ClaudeLimiteDeTaxaError(causa);
      if (causa instanceof Anthropic.NotFoundError) throw new ClaudeModeloInvalidoError(this.model, causa);
      if (causa instanceof Anthropic.APIConnectionError) throw new ClaudeIndisponivelError(causa);
      throw causa;
    }

    const blocoDeTexto = resposta.content.find(
      (bloco): bloco is Anthropic.TextBlock => bloco.type === 'text',
    );
    if (!blocoDeTexto) {
      throw new ClaudeRespostaInvalidaError('nenhum bloco de texto na resposta');
    }

    return formato === 'json' ? removerCercaDeCodigoMarkdown(blocoDeTexto.text) : blocoDeTexto.text;
  }
}
