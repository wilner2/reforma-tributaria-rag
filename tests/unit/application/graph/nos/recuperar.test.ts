import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { classificarRecuperacao, RecuperarNode } from "../../../../../src/application/graph/nos/recuperar.js";
import type { DocumentoIndexado, ResultadoBusca } from "../../../../../src/domain/entities/DocumentoIndexado.js";
import type { EmbeddingProvider } from "../../../../../src/domain/ports/EmbeddingProvider.js";
import type { VectorStoreRepository } from "../../../../../src/domain/ports/VectorStoreRepository.js";

function documento(identificador: string): DocumentoIndexado {
  return {
    identificador,
    norma: 'lc214',
    numeroArtigo: '1º',
    texto: 'texto',
    embedding: [1, 0],
    versaoCorpus: 'v1',
    modeloEmbedding: 'modelo-teste',
  };
}

function vectorStoreFake(resultados: ResultadoBusca[]): VectorStoreRepository & { kRecebido?: number } {
  const store: VectorStoreRepository & { kRecebido?: number } = {
    salvar: async () => {},
    carregar: async () => [],
    buscar: async (_embedding, k) => {
      store.kRecebido = k;
      return resultados;
    },
  };
  return store;
}

const embeddingProviderFake: EmbeddingProvider = { embed: async () => [1, 0] };

describe('classificarRecuperacao', () => {
  it('classifica como vazia quando não há resultados', () => {
    assert.equal(classificarRecuperacao([], 0.7), 'vazia');
  });

  it('classifica como abaixo_do_limiar quando o melhor score não atinge o limiar', () => {
    const resultados: ResultadoBusca[] = [{ documento: documento('a'), score: 0.4 }];
    assert.equal(classificarRecuperacao(resultados, 0.7), 'abaixo_do_limiar');
  });

  it('classifica como ok quando pelo menos um resultado atinge o limiar', () => {
    const resultados: ResultadoBusca[] = [
      { documento: documento('a'), score: 0.4 },
      { documento: documento('b'), score: 0.8 },
    ];
    assert.equal(classificarRecuperacao(resultados, 0.7), 'ok');
  });
});

describe('RecuperarNode', () => {
  it('preserva score e metadados dos documentos retornados', async () => {
    const resultados: ResultadoBusca[] = [{ documento: documento('lc214-art-1º'), score: 0.9 }];
    const node = new RecuperarNode(embeddingProviderFake, vectorStoreFake(resultados), {
      k: 5,
      limiarSimilaridade: 0.7,
    });

    const resultado = await node.executar('o que é o IBS?');

    assert.deepEqual(resultado.resultados, resultados);
    assert.equal(resultado.status, 'ok');
  });

  it('usa o k configurado na busca', async () => {
    const store = vectorStoreFake([]);
    const node = new RecuperarNode(embeddingProviderFake, store, { k: 3, limiarSimilaridade: 0.7 });

    await node.executar('pergunta');

    assert.equal(store.kRecebido, 3);
  });

  it('reporta status vazia quando não há nenhum resultado', async () => {
    const node = new RecuperarNode(embeddingProviderFake, vectorStoreFake([]), { k: 5, limiarSimilaridade: 0.7 });
    const resultado = await node.executar('pergunta');
    assert.equal(resultado.status, 'vazia');
  });

  it('rejeita k não positivo ou não inteiro na criação', () => {
    assert.throws(
      () => new RecuperarNode(embeddingProviderFake, vectorStoreFake([]), { k: 0, limiarSimilaridade: 0.7 }),
      /k deve ser um inteiro positivo/,
    );
    assert.throws(
      () => new RecuperarNode(embeddingProviderFake, vectorStoreFake([]), { k: 2.5, limiarSimilaridade: 0.7 }),
      /k deve ser um inteiro positivo/,
    );
  });

  it('rejeita limiarSimilaridade não numérico (ex.: NaN de env var malformada) na criação', () => {
    assert.throws(
      () => new RecuperarNode(embeddingProviderFake, vectorStoreFake([]), { k: 5, limiarSimilaridade: Number('abc') }),
      /limiarSimilaridade deve ser um número válido/,
    );
  });
});
