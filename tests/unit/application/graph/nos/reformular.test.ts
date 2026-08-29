import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ReformularNode } from "../../../../../src/application/graph/nos/reformular.js";
import type { ChatProvider } from "../../../../../src/domain/ports/ChatProvider.js";

function chatProviderFake(resposta: string): ChatProvider & { promptRecebido?: string } {
  const provider: ChatProvider & { promptRecebido?: string } = {
    chat: async (prompt) => {
      provider.promptRecebido = prompt;
      return resposta;
    },
  };
  return provider;
}

describe('ReformularNode', () => {
  it('retorna a reformulação sem espaços extras', async () => {
    const provider = chatProviderFake('  o que caracteriza o fato gerador do IBS?  ');
    const node = new ReformularNode(provider);

    const reformulada = await node.executar('quando incide o imposto novo?', []);

    assert.equal(reformulada, 'o que caracteriza o fato gerador do IBS?');
  });

  it('inclui a pergunta original e as tentativas anteriores no prompt', async () => {
    const provider = chatProviderFake('reformulada');
    const node = new ReformularNode(provider);

    await node.executar('pergunta original', ['primeira tentativa', 'segunda tentativa']);

    assert.ok(provider.promptRecebido!.includes('pergunta original'));
    assert.ok(provider.promptRecebido!.includes('primeira tentativa'));
    assert.ok(provider.promptRecebido!.includes('segunda tentativa'));
  });

  it('não inclui seção de histórico quando não há tentativas anteriores', async () => {
    const provider = chatProviderFake('reformulada');
    const node = new ReformularNode(provider);

    await node.executar('pergunta original', []);

    assert.ok(!provider.promptRecebido!.includes('Formulações já tentadas'));
  });
});
