import type { DocumentoIndexado, ResultadoBusca } from '../entities/DocumentoIndexado.js';

export interface VectorStoreRepository {
  salvar(documentos: readonly DocumentoIndexado[]): Promise<void>;
  carregar(): Promise<DocumentoIndexado[]>;
  buscar(embeddingConsulta: number[], k: number): Promise<ResultadoBusca[]>;
}
