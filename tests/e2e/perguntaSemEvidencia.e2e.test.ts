import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compor } from './composicao.js';

const diretorioAtual = dirname(fileURLToPath(import.meta.url));
const conjunto = JSON.parse(readFileSync(join(diretorioAtual, '..', '..', 'avaliacao', 'conjunto-referencia.json'), 'utf-8'));

const LIMITES = { limiteReformulacoes: 2, limiteRegeneracoes: 1 };

describe('ResponderPerguntaUseCase (e2e, Claude real) — pergunta sem evidência', () => {
  it('cai em fallback, nunca responde de forma assertiva', async () => {
    const item = conjunto.find((i: { id: string }) => i.id === 'eval-021'); // prazo de prescrição do ITBI
    const { responderPergunta, contarChamadasEmbedding, contarChamadasChat } = compor();

    const inicio = Date.now();
    const resultado = await responderPergunta.executar(item.pergunta, LIMITES);
    const latenciaMs = Date.now() - inicio;

    console.log(
      `[e2e sem evidência] latência=${latenciaMs}ms tentativas=${resultado.tentativas} ` +
        `chamadasEmbedding=${contarChamadasEmbedding()} chamadasChat=${contarChamadasChat()} fallback="${resultado.fallback}"`,
    );

    assert.equal(resultado.erro, undefined, `não deveria haver erro: ${JSON.stringify(resultado.erro)}`);
    assert.equal(resultado.resposta, undefined, 'não deveria gerar resposta assertiva para pergunta sem suporte');
    assert.ok(resultado.fallback, 'deveria ter caído em fallback');
    assert.equal(resultado.citacoes.length, 0);
  });
});
