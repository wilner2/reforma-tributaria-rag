export interface DocumentoIndexado {
  identificador: string;
  norma: string;
  numeroArtigo: string;
  texto: string;
  embedding: number[];
  versaoCorpus: string;
  modeloEmbedding: string;
}

export interface ResultadoBusca {
  documento: DocumentoIndexado;
  score: number;
}
