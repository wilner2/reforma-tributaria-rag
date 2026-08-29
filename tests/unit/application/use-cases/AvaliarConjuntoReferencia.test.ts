import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AvaliarConjuntoReferenciaUseCase, type ExecutorDePergunta, type ItemReferencia } from "../../../../src/application/use-cases/AvaliarConjuntoReferencia.js";
import type { RespostaFinal } from "../../../../src/application/use-cases/ResponderPergunta.js";
import type { DocumentoIndexado, ResultadoBusca } from "../../../../src/domain/entities/DocumentoIndexado.js";

function documento(norma: string, numeroArtigo: string): DocumentoIndexado {
  return {
    identificador: `${norma}-art-${numeroArtigo}`,
    norma,
    numeroArtigo,
    texto: 'texto',
    embedding: [1, 0],
    versaoCorpus: 'v1',
    modeloEmbedding: 'modelo-teste',
  };
}

function resultadoBase(sobrescritas: Partial<RespostaFinal> = {}): RespostaFinal {
  return {
    resposta: undefined,
    citacoes: [],
    tentativas: 1,
    regeneracoes: 0,
    confianca: 0,
    documentosRecuperados: [],
    groundingAprovado: undefined,
    ...sobrescritas,
  };
}

const LIMITES = { limiteReformulacoes: 2, limiteRegeneracoes: 1 };

function executorFake(respostas: Record<string, RespostaFinal>): ExecutorDePergunta {
  return {
    executar: async (pergunta) => {
      const resultado = respostas[pergunta];
      if (!resultado) throw new Error(`sem resposta fake configurada para: ${pergunta}`);
      return resultado;
    },
  };
}

describe('AvaliarConjuntoReferenciaUseCase', () => {
  it('marca fonte e citação corretas quando o gabarito bate com o que foi recuperado e citado', async () => {
    const item: ItemReferencia = {
      id: 'eval-001',
      categoria: 'conceito',
      pergunta: 'o que é o IBS?',
      comSuporte: true,
      citacoesEsperadas: [{ norma: 'lc214', artigo: '1º' }],
    };

    const resultados: ResultadoBusca[] = [{ documento: documento('lc214', '1º'), score: 0.9 }];
    const executor = executorFake({
      'o que é o IBS?': resultadoBase({
        resposta: 'o IBS é...',
        citacoes: [{ norma: 'lc214', artigo: '1º' }],
        documentosRecuperados: resultados,
        groundingAprovado: true,
      }),
    });

    const relatorio = await new AvaliarConjuntoReferenciaUseCase(executor).executar([item], LIMITES);

    assert.equal(relatorio.itens[0]!.fonteRecuperadaCorreta, true);
    assert.equal(relatorio.itens[0]!.citacaoCorreta, true);
    assert.equal(relatorio.itens[0]!.groundingAprovadoSemRegeneracao, true);
    assert.equal(relatorio.metricas.recuperacaoDaFonteCorreta, 1);
    assert.equal(relatorio.metricas.precisaoDeCitacao, 1);
  });

  it('distingue fonte recuperada de citação correta: recuperou certo, mas citou outro artigo', async () => {
    const item: ItemReferencia = {
      id: 'eval-002',
      categoria: 'conceito',
      pergunta: 'pergunta',
      comSuporte: true,
      citacoesEsperadas: [{ norma: 'lc214', artigo: '1º' }],
    };

    const executor = executorFake({
      pergunta: resultadoBase({
        resposta: 'resposta',
        citacoes: [{ norma: 'lc214', artigo: '2º' }],
        documentosRecuperados: [{ documento: documento('lc214', '1º'), score: 0.9 }],
      }),
    });

    const relatorio = await new AvaliarConjuntoReferenciaUseCase(executor).executar([item], LIMITES);

    assert.equal(relatorio.itens[0]!.fonteRecuperadaCorreta, true);
    assert.equal(relatorio.itens[0]!.citacaoCorreta, false);
  });

  it('marca resposta indevidamente assertiva quando responde a uma pergunta sem suporte', async () => {
    const item: ItemReferencia = {
      id: 'eval-019',
      categoria: 'sem-suporte',
      pergunta: 'pergunta sem suporte',
      comSuporte: false,
      citacoesEsperadas: [],
    };

    const executor = executorFake({
      'pergunta sem suporte': resultadoBase({ resposta: 'resposta inventada', citacoes: [{ norma: 'lc214', artigo: '1º' }] }),
    });

    const relatorio = await new AvaliarConjuntoReferenciaUseCase(executor).executar([item], LIMITES);

    assert.equal(relatorio.itens[0]!.respostaIndevidamenteAssertiva, true);
    assert.equal(relatorio.itens[0]!.fonteRecuperadaCorreta, null);
    assert.equal(relatorio.metricas.respostasIndevidamenteAssertivas, 1);
  });

  it('não marca como indevidamente assertivo quando cai em fallback numa pergunta sem suporte', async () => {
    const item: ItemReferencia = {
      id: 'eval-020',
      categoria: 'sem-suporte',
      pergunta: 'pergunta sem suporte',
      comSuporte: false,
      citacoesEsperadas: [],
    };

    const executor = executorFake({
      'pergunta sem suporte': resultadoBase({ fallback: 'não há evidência suficiente' }),
    });

    const relatorio = await new AvaliarConjuntoReferenciaUseCase(executor).executar([item], LIMITES);

    assert.equal(relatorio.itens[0]!.respostaIndevidamenteAssertiva, false);
    assert.equal(relatorio.metricas.respostasIndevidamenteAssertivas, 0);
  });

  it('conta falha de sistema quando o resultado tem erro, sem contar como resposta assertiva', async () => {
    const item: ItemReferencia = {
      id: 'eval-021',
      categoria: 'conceito',
      pergunta: 'pergunta',
      comSuporte: true,
      citacoesEsperadas: [{ norma: 'lc214', artigo: '1º' }],
    };

    const executor = executorFake({
      pergunta: resultadoBase({ erro: { etapa: 'recuperacao', motivo: 'falha ao recuperar documentos' } }),
    });

    const relatorio = await new AvaliarConjuntoReferenciaUseCase(executor).executar([item], LIMITES);

    assert.equal(relatorio.itens[0]!.falhaSistema, true);
    assert.equal(relatorio.metricas.falhasDeSistema, 1);
  });

  it('groundingAprovadoSemRegeneracao é null quando nenhuma resposta foi gerada', async () => {
    const item: ItemReferencia = {
      id: 'eval-022',
      categoria: 'conceito',
      pergunta: 'pergunta',
      comSuporte: true,
      citacoesEsperadas: [{ norma: 'lc214', artigo: '1º' }],
    };

    const executor = executorFake({ pergunta: resultadoBase({ fallback: 'limite de reformulações esgotado' }) });

    const relatorio = await new AvaliarConjuntoReferenciaUseCase(executor).executar([item], LIMITES);

    assert.equal(relatorio.itens[0]!.groundingAprovadoSemRegeneracao, null);
  });

  it('groundingAprovadoSemRegeneracao é false quando precisou regenerar, mesmo que tenha sido aprovado no final', async () => {
    const item: ItemReferencia = {
      id: 'eval-023',
      categoria: 'conceito',
      pergunta: 'pergunta',
      comSuporte: true,
      citacoesEsperadas: [{ norma: 'lc214', artigo: '1º' }],
    };

    const executor = executorFake({
      pergunta: resultadoBase({
        resposta: 'resposta',
        citacoes: [{ norma: 'lc214', artigo: '1º' }],
        groundingAprovado: true,
        regeneracoes: 1,
      }),
    });

    const relatorio = await new AvaliarConjuntoReferenciaUseCase(executor).executar([item], LIMITES);

    assert.equal(relatorio.itens[0]!.groundingAprovadoSemRegeneracao, false);
  });

  it('calcula métricas agregadas sobre múltiplos itens', async () => {
    const itens: ItemReferencia[] = [
      { id: 'a', categoria: 'conceito', pergunta: 'a', comSuporte: true, citacoesEsperadas: [{ norma: 'lc214', artigo: '1º' }] },
      { id: 'b', categoria: 'conceito', pergunta: 'b', comSuporte: true, citacoesEsperadas: [{ norma: 'lc214', artigo: '2º' }] },
      { id: 'c', categoria: 'sem-suporte', pergunta: 'c', comSuporte: false, citacoesEsperadas: [] },
    ];

    const executor = executorFake({
      a: resultadoBase({
        resposta: 'x',
        citacoes: [{ norma: 'lc214', artigo: '1º' }],
        documentosRecuperados: [{ documento: documento('lc214', '1º'), score: 0.9 }],
        groundingAprovado: true,
      }),
      b: resultadoBase({ fallback: 'insuficiente' }),
      c: resultadoBase({ fallback: 'sem suporte' }),
    });

    const relatorio = await new AvaliarConjuntoReferenciaUseCase(executor).executar(itens, LIMITES);

    assert.equal(relatorio.metricas.totalItens, 3);
    assert.equal(relatorio.metricas.recuperacaoDaFonteCorreta, 0.5);
    assert.equal(relatorio.metricas.precisaoDeCitacao, 0.5);
    assert.equal(relatorio.metricas.respostasIndevidamenteAssertivas, 0);
    assert.equal(relatorio.metricas.falhasDeSistema, 0);
  });
});
