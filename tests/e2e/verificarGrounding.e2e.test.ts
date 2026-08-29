import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { VerificarGroundingNode } from "../../src/application/graph/nos/verificarGrounding.js";
import { ClaudeChatProvider } from "../../src/infrastructure/claude/ClaudeChatProvider.js";
import { config } from "../../src/infrastructure/config.js";
import type { DocumentoIndexado, ResultadoBusca } from "../../src/domain/entities/DocumentoIndexado.js";

function documento(texto: string): DocumentoIndexado {
  return {
    identificador: 'lc214-art-1º',
    norma: 'lc214',
    numeroArtigo: '1º',
    texto,
    embedding: [],
    versaoCorpus: 'v-e2e',
    modeloEmbedding: 'e2e',
  };
}

/**
 * T-018: grounding reprovado contra o modelo de chat real — não é possível "forçar" um LLM a
 * alucinar de forma 100% determinística, então usamos uma resposta que contradiz abertamente o
 * único trecho fornecido (inventa uma alíquota numérica que não existe em lugar nenhum do
 * contexto), o cenário mais claro possível para o verificador detectar.
 */
describe('VerificarGroundingNode (e2e, Claude real)', () => {
  it('grounding reprovado: detecta afirmação com alíquota numérica não presente no contexto', async () => {
    const resultados: ResultadoBusca[] = [
      {
        documento: documento(
          'Art. 1º Ficam instituídos o Imposto sobre Bens e Serviços (IBS) e a Contribuição Social sobre Bens e Serviços (CBS), informados pelo princípio da neutralidade.',
        ),
        score: 0.9,
      },
    ];
    const respostaComAfirmacaoInventada =
      'O IBS é instituído com alíquota fixa de 27,5% em todo o território nacional, conforme o artigo citado.';

    const chatProvider = new ClaudeChatProvider(config.claudeModel);
    const node = new VerificarGroundingNode(chatProvider);

    const inicio = Date.now();
    const resultado = await node.executar(respostaComAfirmacaoInventada, resultados);
    const latenciaMs = Date.now() - inicio;

    console.log(
      `[e2e grounding reprovado] latência=${latenciaMs}ms suportado=${resultado.suportado} trechosNaoSuportados=${JSON.stringify(resultado.trechosNaoSuportados)}`,
    );

    assert.equal(resultado.suportado, false, 'o modelo deveria ter reprovado uma alíquota numérica inventada');
    assert.ok(resultado.trechosNaoSuportados.length > 0);
  });

  it('grounding aprovado: confirma uma afirmação que reproduz literalmente o contexto', async () => {
    const resultados: ResultadoBusca[] = [
      { documento: documento('Art. 1º O IBS e a CBS são informados pelo princípio da neutralidade.'), score: 0.9 },
    ];
    const respostaFiel = 'O IBS e a CBS são informados pelo princípio da neutralidade.';

    const chatProvider = new ClaudeChatProvider(config.claudeModel);
    const node = new VerificarGroundingNode(chatProvider);

    const inicio = Date.now();
    const resultado = await node.executar(respostaFiel, resultados);
    const latenciaMs = Date.now() - inicio;

    console.log(`[e2e grounding aprovado] latência=${latenciaMs}ms suportado=${resultado.suportado}`);

    assert.equal(resultado.suportado, true);
  });
});
