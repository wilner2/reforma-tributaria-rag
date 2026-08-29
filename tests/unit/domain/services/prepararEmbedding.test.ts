import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizarParaEmbedding } from "../../../../src/domain/services/prepararEmbedding.js";

describe('normalizarParaEmbedding', () => {
  it('colapsa sequência longa de pontos repetidos', () => {
    const texto = `Art. 3º ${'.'.repeat(80)}`;
    const resultado = normalizarParaEmbedding(texto);

    assert.ok(!resultado.includes('.'.repeat(4)));
    assert.ok(resultado.includes('...'));
    assert.ok(resultado.length < texto.length);
  });

  it('não altera texto sem repetição longa', () => {
    const texto = 'Art. 1º O IBS será instituído por lei complementar, nos termos do art. 156-A.';
    assert.equal(normalizarParaEmbedding(texto), texto);
  });

  it('não colapsa letras ou números repetidos (só símbolos)', () => {
    const texto = 'aaaaaaaa 11111111';
    assert.equal(normalizarParaEmbedding(texto), texto);
  });

  it('preserva sequências curtas (até 3 repetições)', () => {
    const texto = 'reticências assim... continuam iguais';
    assert.equal(normalizarParaEmbedding(texto), texto);
  });
});
