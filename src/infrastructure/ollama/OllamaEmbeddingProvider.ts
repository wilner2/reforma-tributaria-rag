import type { EmbeddingProvider } from '../../domain/ports/EmbeddingProvider.js';
import { fetchOllama } from './fetchOllama.js';

function validarEmbedding(corpo: unknown): number[] {
  const embedding = (corpo as Record<string, unknown> | null)?.['embedding'];
  if (!Array.isArray(embedding) || embedding.length === 0 || !embedding.every((valor) => typeof valor === 'number' && Number.isFinite(valor))) {
    throw new Error(`ollama retornou um embedding inválido (esperado array de números não vazio): ${JSON.stringify(corpo)}`);
  }
  return embedding;
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  public constructor(
    private readonly url: string,
    private readonly model: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  public async embed(texto: string): Promise<number[]> {
    const response = await fetchOllama(this.fetchImpl, `${this.url}/api/embeddings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: this.model, prompt: texto }),
    });

    if (!response.ok) {
      throw new Error(`ollama respondeu ${response.status}: ${await response.text()}`);
    }

    return validarEmbedding(await response.json());
  }
}
