import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { OllamaEmbeddingProvider } from "../../../../src/infrastructure/ollama/OllamaEmbeddingProvider.js";
import { OllamaIndisponivelError } from "../../../../src/domain/errors/ErrosOllama.js";

describe('OllamaEmbeddingProvider', () => {
  it('permite injetar o cliente HTTP', async () => {
    let url = '';
    const provider = new OllamaEmbeddingProvider('http://ollama.test', 'modelo-teste', async (input) => {
      url = String(input);
      return new Response(JSON.stringify({ embedding: [0.1, 0.2] }), { status: 200 });
    });

    assert.deepEqual(await provider.embed('texto legal'), [0.1, 0.2]);
    assert.equal(url, 'http://ollama.test/api/embeddings');
  });

  it('converte falha de conexão em OllamaIndisponivelError', async () => {
    const provider = new OllamaEmbeddingProvider('http://ollama.test', 'modelo-teste', async () => {
      throw new TypeError('fetch failed');
    });

    await assert.rejects(() => provider.embed('texto legal'), OllamaIndisponivelError);
  });

  it('rejeita resposta sem o campo embedding', async () => {
    const provider = new OllamaEmbeddingProvider('http://ollama.test', 'modelo-teste', async () => new Response(JSON.stringify({}), { status: 200 }));
    await assert.rejects(() => provider.embed('texto legal'), /embedding inválido/);
  });

  it('rejeita resposta com embedding vazio', async () => {
    const provider = new OllamaEmbeddingProvider(
      'http://ollama.test',
      'modelo-teste',
      async () => new Response(JSON.stringify({ embedding: [] }), { status: 200 }),
    );
    await assert.rejects(() => provider.embed('texto legal'), /embedding inválido/);
  });

  it('rejeita resposta com embedding contendo valores não numéricos', async () => {
    const provider = new OllamaEmbeddingProvider(
      'http://ollama.test',
      'modelo-teste',
      async () => new Response(JSON.stringify({ embedding: [0.1, 'nao-numero', 0.3] }), { status: 200 }),
    );
    await assert.rejects(() => provider.embed('texto legal'), /embedding inválido/);
  });
});
