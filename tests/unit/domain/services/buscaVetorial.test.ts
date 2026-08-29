import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buscarMaisSimilares } from "../../../../src/domain/services/buscaVetorial.js";
import type { DocumentoIndexado } from "../../../../src/domain/entities/DocumentoIndexado.js";

function documento(identificador: string, embedding: number[]): DocumentoIndexado {
  return {
    identificador,
    numeroArtigo: '1',
    norma: 'teste',
    texto: identificador,
    embedding,
    versaoCorpus: 'v-teste',
    modeloEmbedding: 'modelo-teste',
  };
}

describe('buscarMaisSimilares', () => {
  it('ordena por similaridade de cosseno, mais próximo primeiro', () => {
    const documentos = [
      documento('ortogonal', [0, 1]),
      documento('identico', [1, 0]),
      documento('oposto', [-1, 0]),
    ];

    const resultado = buscarMaisSimilares(documentos, [1, 0], 3);

    assert.equal(resultado[0]!.documento.identificador, 'identico');
    assert.ok(Math.abs(resultado[0]!.score - 1) < 1e-9);
    assert.equal(resultado[2]!.documento.identificador, 'oposto');
    assert.ok(Math.abs(resultado[2]!.score - -1) < 1e-9);
  });

  it('respeita o limite k', () => {
    const documentos = [documento('a', [1, 0]), documento('b', [1, 0]), documento('c', [1, 0])];
    assert.equal(buscarMaisSimilares(documentos, [1, 0], 2).length, 2);
  });

  it('retorna lista vazia quando não há documentos indexados (índice vazio)', () => {
    assert.deepEqual(buscarMaisSimilares([], [1, 0], 5), []);
  });

  it('retorna todos os documentos, sem erro, quando k é maior que o tamanho da coleção', () => {
    const documentos = [documento('a', [1, 0]), documento('b', [0, 1])];
    const resultado = buscarMaisSimilares(documentos, [1, 0], 1000);
    assert.equal(resultado.length, 2);
  });

  it('lança erro claro quando os embeddings têm dimensões incompatíveis (ex.: índice de outro modelo)', () => {
    const documentos = [documento('a', [1, 0, 0])];
    assert.throws(() => buscarMaisSimilares(documentos, [1, 0], 5), /dimensões incompatíveis/);
  });
});
