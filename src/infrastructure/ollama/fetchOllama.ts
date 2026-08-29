import { OllamaIndisponivelError } from '../../domain/errors/ErrosOllama.js';

/** Chama `fetchImpl`, convertendo falha de conexão (Ollama não rodando) em erro de domínio claro. */
export async function fetchOllama(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetchImpl(url, init);
  } catch (causa) {
    throw new OllamaIndisponivelError(url, causa);
  }
}
