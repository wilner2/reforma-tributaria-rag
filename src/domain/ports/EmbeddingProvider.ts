export interface EmbeddingProvider {
  embed(texto: string): Promise<number[]>;
}
