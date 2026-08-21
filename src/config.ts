export const config = {
  ollamaUrl: process.env['OLLAMA_URL'] ?? 'http://localhost:11434',
  ollamaEmbeddingModel: process.env['OLLAMA_EMBEDDING_MODEL'] ?? 'nomic-embed-text',
  ollamaChatModel: process.env['OLLAMA_CHAT_MODEL'] ?? 'llama3.1',
  indiceVetorialDir: process.env['INDICE_VETORIAL_DIR'] ?? './indice-vetorial',
  corpusDir: process.env['CORPUS_DIR'] ?? './corpus',
};
