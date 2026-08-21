import { config } from '../config.js';

interface OllamaEmbeddingResponse {
  embedding: number[];
}

export async function embed(texto: string): Promise<number[]> {
  const response = await fetch(`${config.ollamaUrl}/api/embeddings`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: config.ollamaEmbeddingModel, prompt: texto }),
  });

  if (!response.ok) {
    throw new Error(`ollama respondeu ${response.status}: ${await response.text()}`);
  }

  const body = (await response.json()) as OllamaEmbeddingResponse;
  return body.embedding;
}
