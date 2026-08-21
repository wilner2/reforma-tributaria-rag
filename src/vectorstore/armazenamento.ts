import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { config } from '../config.js';

export interface DocumentoIndexado {
  identificador: string;
  numeroArtigo: string;
  fonte: string;
  texto: string;
  embedding: number[];
}

function caminhoIndice(): string {
  return join(config.indiceVetorialDir, 'indice.json');
}

export async function salvarIndice(documentos: DocumentoIndexado[]): Promise<void> {
  const caminho = caminhoIndice();
  await mkdir(dirname(caminho), { recursive: true });
  await writeFile(caminho, JSON.stringify(documentos));
}

export async function carregarIndice(): Promise<DocumentoIndexado[]> {
  const conteudo = await readFile(caminhoIndice(), 'utf-8');
  return JSON.parse(conteudo) as DocumentoIndexado[];
}

function similaridadeCosseno(a: number[], b: number[]): number {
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

export interface ResultadoBusca {
  documento: DocumentoIndexado;
  score: number;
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
