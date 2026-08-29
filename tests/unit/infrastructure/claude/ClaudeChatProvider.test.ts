import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ClaudeChatProvider } from "../../../../src/infrastructure/claude/ClaudeChatProvider.js";
import {
  ClaudeAutenticacaoError,
  ClaudeIndisponivelError,
  ClaudeLimiteDeTaxaError,
  ClaudeModeloInvalidoError,
} from "../../../../src/domain/errors/ErrosClaude.js";

function respostaClaude(texto: string): Response {
  return new Response(
    JSON.stringify({
      id: 'msg_teste',
      type: 'message',
      role: 'assistant',
      content: [{ type: 'text', text: texto }],
      model: 'claude-haiku-4-5',
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 5 },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

function respostaErro(status: number, tipo: string): Response {
  return new Response(JSON.stringify({ type: 'error', error: { type: tipo, message: 'erro de teste' } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('ClaudeChatProvider', () => {
  it('retorna o texto do bloco de resposta', async () => {
    const provider = new ClaudeChatProvider('claude-haiku-4-5', 'chave-de-teste', async () =>
      respostaClaude('{"ok":true}'),
    );

    assert.equal(await provider.chat('pergunta'), '{"ok":true}');
  });

  it('envia o prompt e o modelo configurado na requisição', async () => {
    let corpoRecebido: Record<string, unknown> | undefined;
    const provider = new ClaudeChatProvider('claude-haiku-4-5', 'chave-de-teste', async (_input, init) => {
      corpoRecebido = JSON.parse(String(init?.body));
      return respostaClaude('resposta');
    });

    await provider.chat('minha pergunta');

    assert.equal(corpoRecebido?.['model'], 'claude-haiku-4-5');
    const mensagens = corpoRecebido?.['messages'] as { role: string; content: string }[];
    assert.equal(mensagens[0]!.role, 'user');
    assert.ok(mensagens[0]!.content.includes('minha pergunta'));
  });

  it('remove cerca de código markdown do JSON quando formato "json" é pedido', async () => {
    const provider = new ClaudeChatProvider('claude-haiku-4-5', 'chave-de-teste', async () =>
      respostaClaude('```json\n{"suficiente": true}\n```'),
    );

    assert.equal(await provider.chat('pergunta', 'json'), '{"suficiente": true}');
  });

  it('não mexe na resposta quando não há cerca de código markdown', async () => {
    const provider = new ClaudeChatProvider('claude-haiku-4-5', 'chave-de-teste', async () =>
      respostaClaude('{"suficiente": true}'),
    );

    assert.equal(await provider.chat('pergunta', 'json'), '{"suficiente": true}');
  });

  it('converte falha de autenticação em ClaudeAutenticacaoError', async () => {
    const provider = new ClaudeChatProvider('claude-haiku-4-5', 'chave-invalida', async () =>
      respostaErro(401, 'authentication_error'),
    );

    await assert.rejects(() => provider.chat('pergunta'), ClaudeAutenticacaoError);
  });

  it('converte limite de taxa em ClaudeLimiteDeTaxaError', async () => {
    const provider = new ClaudeChatProvider('claude-haiku-4-5', 'chave-de-teste', async () =>
      respostaErro(429, 'rate_limit_error'),
    );

    await assert.rejects(() => provider.chat('pergunta'), ClaudeLimiteDeTaxaError);
  });

  it('converte modelo inexistente em ClaudeModeloInvalidoError', async () => {
    const provider = new ClaudeChatProvider('modelo-que-nao-existe', 'chave-de-teste', async () =>
      respostaErro(404, 'not_found_error'),
    );

    await assert.rejects(() => provider.chat('pergunta'), ClaudeModeloInvalidoError);
  });

  it('converte falha de conexão em ClaudeIndisponivelError', async () => {
    const provider = new ClaudeChatProvider('claude-haiku-4-5', 'chave-de-teste', async () => {
      throw new TypeError('fetch failed');
    });

    await assert.rejects(() => provider.chat('pergunta'), ClaudeIndisponivelError);
  });
});
