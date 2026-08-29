import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AvaliarRelevanciaNode } from "../../../../../src/application/graph/nos/avaliarRelevancia.js";
import type { DocumentoIndexado, ResultadoBusca } from "../../../../../src/domain/entities/DocumentoIndexado.js";
import type { ChatProvider } from "../../../../../src/domain/ports/ChatProvider.js";

function documento(): DocumentoIndexado {
  return {
    identificador: 'lc214-art-1º',
    norma: 'lc214',
    numeroArtigo: '1º',
    texto: 'O IBS será instituído por lei complementar.',
    embedding: [1, 0],
    versaoCorpus: 'v1',
    modeloEmbedding: 'modelo-teste',
  };
}

function chatProviderFake(resposta: string): ChatProvider & { promptRecebido?: string; formatoRecebido?: string } {
  const provider: ChatProvider & { promptRecebido?: string; formatoRecebido?: string } = {
    chat: async (prompt, formato) => {
      provider.promptRecebido = prompt;
      provider.formatoRecebido = formato;
      return resposta;
    },
  };
  return provider;
}

const RESULTADOS: ResultadoBusca[] = [{ documento: documento(), score: 0.9 }];

describe('AvaliarRelevanciaNode', () => {
  it('interpreta uma avaliação suficiente', async () => {
    const provider = chatProviderFake('{"suficiente": true, "motivo": "o art. 1º responde diretamente"}');
    const node = new AvaliarRelevanciaNode(provider);

    const avaliacao = await node.executar('o que é o IBS?', RESULTADOS);

    assert.equal(avaliacao.suficiente, true);
    assert.equal(avaliacao.motivo, 'o art. 1º responde diretamente');
    assert.equal(provider.formatoRecebido, 'json');
  });

  it('interpreta uma avaliação insuficiente', async () => {
    const provider = chatProviderFake('{"suficiente": false, "motivo": "não menciona alíquota"}');
    const node = new AvaliarRelevanciaNode(provider);

    const avaliacao = await node.executar('qual a alíquota do IBS?', RESULTADOS);

    assert.equal(avaliacao.suficiente, false);
  });

  it('inclui a pergunta e o texto dos documentos no prompt', async () => {
    const provider = chatProviderFake('{"suficiente": true, "motivo": "ok"}');
    const node = new AvaliarRelevanciaNode(provider);

    await node.executar('o que é o IBS?', RESULTADOS);

    assert.ok(provider.promptRecebido!.includes('o que é o IBS?'));
    assert.ok(provider.promptRecebido!.includes('O IBS será instituído por lei complementar.'));
  });

  it('lança erro claro quando a resposta não é JSON válido', async () => {
    const provider = chatProviderFake('não é json');
    const node = new AvaliarRelevanciaNode(provider);

    await assert.rejects(() => node.executar('pergunta', RESULTADOS), /não é JSON válido/);
  });

  it('lança erro claro quando o JSON não tem o formato esperado', async () => {
    const provider = chatProviderFake('{"resposta": "sim"}');
    const node = new AvaliarRelevanciaNode(provider);

    await assert.rejects(() => node.executar('pergunta', RESULTADOS), /formato inesperado/);
  });
});
