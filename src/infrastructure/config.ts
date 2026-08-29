function numeroEnv(nome: string, valorPadrao: number): number {
  const bruto = process.env[nome];
  return bruto === undefined ? valorPadrao : Number(bruto);
}

export const config = {
  ollamaUrl: process.env['OLLAMA_URL'] ?? 'http://localhost:11434',
  ollamaEmbeddingModel: process.env['OLLAMA_EMBEDDING_MODEL'] ?? 'nomic-embed-text',
  claudeModel: process.env['CLAUDE_MODEL'] ?? 'claude-haiku-4-5',
  indiceVetorialDir: process.env['INDICE_VETORIAL_DIR'] ?? './indice-vetorial',
  corpusDir: process.env['CORPUS_DIR'] ?? './corpus',
  recuperacao: {
    k: numeroEnv('RAG_K', 5),
    limiarSimilaridade: numeroEnv('RAG_LIMIAR_SIMILARIDADE', 0.5),
  },
  limites: {
    limiteReformulacoes: numeroEnv('RAG_LIMITE_REFORMULACOES', 2),
    limiteRegeneracoes: numeroEnv('RAG_LIMITE_REGENERACOES', 1),
  },
};
