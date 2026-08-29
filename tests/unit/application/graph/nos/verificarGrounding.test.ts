import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { VerificarGroundingNode } from "../../../../../src/application/graph/nos/verificarGrounding.js";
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

function chatProviderFake(resposta: string): ChatProvider {
  return { chat: async () => resposta };
}

const RESULTADOS: ResultadoBusca[] = [{ documento: documento(), score: 0.9 }];

describe('VerificarGroundingNode', () => {
  it('reporta suportado quando o modelo confirma', async () => {
    const node = new VerificarGroundingNode(chatProviderFake('{"suportado": true, "trechosNaoSuportados": []}'));
    const resultado = await node.executar('o IBS é instituído por lei complementar', RESULTADOS);

    assert.equal(resultado.suportado, true);
    assert.deepEqual(resultado.trechosNaoSuportados, []);
  });

  it('reporta trechos não suportados quando o modelo os aponta', async () => {
    const node = new VerificarGroundingNode(
      chatProviderFake('{"suportado": false, "trechosNaoSuportados": ["a alíquota é de 12%"]}'),
    );
    const resultado = await node.executar('a alíquota do IBS é 12%', RESULTADOS);

    assert.equal(resultado.suportado, false);
    assert.deepEqual(resultado.trechosNaoSuportados, ['a alíquota é de 12%']);
  });

  it('lança erro claro quando a resposta não é JSON válido', async () => {
    const node = new VerificarGroundingNode(chatProviderFake('não é json'));
    await assert.rejects(() => node.executar('resposta', RESULTADOS), /não é JSON válido/);
  });

  it('lança erro claro quando o formato não bate com o esperado', async () => {
    const node = new VerificarGroundingNode(chatProviderFake('{"ok": true}'));
    await assert.rejects(() => node.executar('resposta', RESULTADOS), /formato inesperado/);
  });
});
