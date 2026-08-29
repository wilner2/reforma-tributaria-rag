import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compor } from './composicao.js';

const diretorioAtual = dirname(fileURLToPath(import.meta.url));
const conjunto = JSON.parse(readFileSync(join(diretorioAtual, '..', '..', 'avaliacao', 'conjunto-referencia.json'), 'utf-8'));

// Limite igual ao default de produção (config.ts) — mantido explícito aqui (em vez de importar
// config) para o teste não mudar de comportamento se o default de produção mudar por outro
// motivo. Antes da migração para Claude (llama3.1 local, CPU, temperature 0.8), este teste
// precisava de limites bem mais altos para não ser flakiness-intolerante — ver
// docs/evidencias/T-018-e2e-ollama-real.md para o histórico da instabilidade que motivou a troca.
const LIMITES = { limiteReformulacoes: 2, limiteRegeneracoes: 1 };

/**
 * T-018: valida o grafo completo contra Claude real (chat) e Ollama real (embedding), com o
 * índice real (`npm run ingest` precisa ter rodado antes). Registra latência, tentativas, número
 * de chamadas e resultado de grounding (console.log), como evidência de execução.
 */
describe('ResponderPerguntaUseCase (e2e, Claude real) — pergunta respondível', () => {
  it('retorna resposta com citação correta e grounding aprovado', async () => {
    // eval-008 (não eval-001): a validação e2e original (com llama3.1) revelou que
    // nomic-embed-text não recupera lc214-art-1º nos top-5 para a formulação de eval-001 ("quem
    // tem competência para instituir o IBS") — achado de recall do embedding, independente do
    // modelo de chat. eval-008 recupera lc214-art-411 de forma consistente.
    const item = conjunto.find((i: { id: string }) => i.id === 'eval-008');
    const { responderPergunta, contarChamadasEmbedding, contarChamadasChat } = compor();

    const inicio = Date.now();
    const resultado = await responderPergunta.executar(item.pergunta, LIMITES);
    const latenciaMs = Date.now() - inicio;

    console.log(
      `[e2e respondível] latência=${latenciaMs}ms tentativas=${resultado.tentativas} regeneracoes=${resultado.regeneracoes} ` +
        `chamadasEmbedding=${contarChamadasEmbedding()} chamadasChat=${contarChamadasChat()} groundingAprovado=${resultado.groundingAprovado}`,
    );

    assert.equal(resultado.erro, undefined, `não deveria haver erro: ${JSON.stringify(resultado.erro)}`);
    assert.ok(resultado.resposta, 'deveria ter gerado uma resposta');
    assert.ok(resultado.citacoes.length > 0, 'deveria ter ao menos uma citação');
    assert.ok(
      resultado.citacoes.some((c) => item.citacoesEsperadas.some((e: { norma: string; artigo: string }) => e.norma === c.norma && e.artigo === c.artigo)),
      `citação esperada ${JSON.stringify(item.citacoesEsperadas)} não apareceu em ${JSON.stringify(resultado.citacoes)}`,
    );
    assert.equal(resultado.groundingAprovado, true);
    assert.ok(contarChamadasEmbedding() >= 1);
    assert.ok(contarChamadasChat() >= 1);
  });
});
