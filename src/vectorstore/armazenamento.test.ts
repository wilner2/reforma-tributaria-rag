import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buscarMaisSimilares, type DocumentoIndexado } from './armazenamento.js';

function documento(identificador: string, embedding: number[]): DocumentoIndexado {
  return { identificador, numeroArtigo: '1', fonte: 'teste', texto: identificador, embedding };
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
});
