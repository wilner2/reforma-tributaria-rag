import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { compor } from './composicao.js';

const LIMITES = { limiteReformulacoes: 1, limiteRegeneracoes: 1 };

/**
 * T-018: as duas formas de falha de infraestrutura que UC-05 exige distinguir — serviço fora do
 * ar (nada escutando na porta) vs. serviço no ar mas modelo não baixado. As duas devem terminar
 * em `resultado.erro`, nunca lançar exceção não tratada nem devolver uma resposta sem base.
 */
describe('Falhas de Ollama (e2e)', () => {
  it('Ollama indisponível: URL sem nada escutando gera erro diagnosticável, não exceção', async () => {
    const { responderPergunta } = compor({ ollamaUrl: 'http://localhost:9999' });

    const inicio = Date.now();
    const resultado = await responderPergunta.executar('o que é o IBS?', LIMITES);
    const latenciaMs = Date.now() - inicio;

    console.log(`[e2e Ollama indisponível] latência=${latenciaMs}ms erro=${JSON.stringify(resultado.erro)}`);

    assert.ok(resultado.erro, 'deveria ter registrado um erro');
    assert.equal(resultado.erro!.etapa, 'recuperacao');
    assert.ok(resultado.erro!.causa instanceof Error);
    assert.match((resultado.erro!.causa as Error).message, /não foi possível conectar ao Ollama/);
    assert.equal(resultado.resposta, undefined);
  });

  it('modelo inexistente: Ollama disponível mas modelo não baixado gera erro diagnosticável', async () => {
    const { responderPergunta } = compor({ modeloEmbedding: 'modelo-que-nao-existe-no-ollama' });

    const inicio = Date.now();
    const resultado = await responderPergunta.executar('o que é o IBS?', LIMITES);
    const latenciaMs = Date.now() - inicio;

    console.log(`[e2e modelo inexistente] latência=${latenciaMs}ms erro=${JSON.stringify(resultado.erro)}`);

    assert.ok(resultado.erro, 'deveria ter registrado um erro');
    assert.equal(resultado.erro!.etapa, 'recuperacao');
    assert.equal(resultado.resposta, undefined);
  });
});
