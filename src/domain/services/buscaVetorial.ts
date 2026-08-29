import type { DocumentoIndexado, ResultadoBusca } from '../entities/DocumentoIndexado.js';

function similaridadeCosseno(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(
      `embeddings com dimensões incompatíveis: ${a.length} e ${b.length} — o índice pode ter sido gerado com um modelo de embedding diferente do configurado (rode "npm run ingest" novamente)`,
    );
  }

  let produtoEscalar = 0;
  let normaA = 0;
  let normaB = 0;
  for (let i = 0; i < a.length; i++) {
    produtoEscalar += a[i]! * b[i]!;
    normaA += a[i]! * a[i]!;
    normaB += b[i]! * b[i]!;
  }
  return produtoEscalar / (Math.sqrt(normaA) * Math.sqrt(normaB));
}

export function buscarMaisSimilares(
  documentos: readonly DocumentoIndexado[],
  embeddingConsulta: number[],
  k: number,
): ResultadoBusca[] {
  return documentos
    .map((documento) => ({ documento, score: similaridadeCosseno(documento.embedding, embeddingConsulta) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
