export class ErroOllama extends Error {}

export class OllamaIndisponivelError extends ErroOllama {
  public constructor(url: string, causa: unknown) {
    super(`não foi possível conectar ao Ollama em "${url}" — verifique se está rodando ("ollama serve")`, {
      cause: causa,
    });
    this.name = 'OllamaIndisponivelError';
  }
}
