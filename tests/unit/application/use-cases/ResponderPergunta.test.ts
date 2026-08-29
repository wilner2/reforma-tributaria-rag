import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ResponderPerguntaUseCase } from "../../../../src/application/use-cases/ResponderPergunta.js";
import { criarEstadoInicial, type EstadoGrafo } from "../../../../src/application/graph/estado.js";
import type { GrafoCorretivoExecutavel } from "../../../../src/application/graph/grafoCorretivo.js";
import type { DocumentoIndexado, ResultadoBusca } from "../../../../src/domain/entities/DocumentoIndexado.js";

function documento(numeroArtigo: string): DocumentoIndexado {
  return {
    identificador: `lc214-art-${numeroArtigo}`,
    norma: 'lc214',
    numeroArtigo,
    texto: 'texto',
    embedding: [1, 0],
    versaoCorpus: 'v1',
    modeloEmbedding: 'modelo-teste',
  };
}

function resultados(score: number): ResultadoBusca[] {
  return [{ documento: documento('1º'), score }];
}

const LIMITES = { limiteReformulacoes: 2, limiteRegeneracoes: 1 };

function grafoFake(estado: EstadoGrafo): GrafoCorretivoExecutavel {
  return { executar: async () => estado };
}

describe('ResponderPerguntaUseCase', () => {
  it('caminho de sucesso: retorna resposta, citações, tentativas e confiança', async () => {
    const estadoFinal: EstadoGrafo = {
      ...criarEstadoInicial('o que é o IBS?', LIMITES),
      tentativas: [{ pergunta: 'o que é o IBS?', resultados: resultados(0.9), avaliacao: { suficiente: true, motivo: 'ok' } }],
      resposta: 'o IBS é instituído por lei complementar',
      citacoes: [{ norma: 'lc214', artigo: '1º' }],
      groundingAprovado: true,
    };

    const useCase = new ResponderPerguntaUseCase(grafoFake(estadoFinal));
    const resultado = await useCase.executar('o que é o IBS?', LIMITES);

    assert.equal(resultado.resposta, 'o IBS é instituído por lei complementar');
    assert.equal(resultado.citacoes.length, 1);
    assert.equal(resultado.tentativas, 1);
    assert.ok(resultado.confianca > 0);
    assert.equal(resultado.fallback, undefined);
  });

  it('caminho de recuperação insuficiente: mapeia o fallback e zera a confiança', async () => {
    const estadoFinal: EstadoGrafo = {
      ...criarEstadoInicial('pergunta sem suporte no corpus', LIMITES),
      tentativas: [
        { pergunta: 'pergunta sem suporte no corpus', resultados: [], avaliacao: { suficiente: false, motivo: 'vazio' } },
        { pergunta: 'reformulada 1', resultados: [], avaliacao: { suficiente: false, motivo: 'vazio' } },
        { pergunta: 'reformulada 2', resultados: [], avaliacao: { suficiente: false, motivo: 'vazio' } },
      ],
      fallback: { motivo: 'limite de 2 reformulação(ões) esgotado sem contexto suficiente — última avaliação: "vazio"' },
    };

    const useCase = new ResponderPerguntaUseCase(grafoFake(estadoFinal));
    const resultado = await useCase.executar('pergunta sem suporte no corpus', LIMITES);

    assert.equal(resultado.resposta, undefined);
    assert.equal(resultado.citacoes.length, 0);
    assert.equal(resultado.tentativas, 3);
    assert.equal(resultado.confianca, 0);
    assert.ok(resultado.fallback?.includes('limite de 2 reformulação'));
  });

  it('caminho de grounding reprovado até o limite: mapeia o fallback da etapa de geração/grounding', async () => {
    const estadoFinal: EstadoGrafo = {
      ...criarEstadoInicial('pergunta', LIMITES),
      tentativas: [{ pergunta: 'pergunta', resultados: resultados(0.8), avaliacao: { suficiente: true, motivo: 'ok' } }],
      regeneracoes: LIMITES.limiteRegeneracoes,
      groundingAprovado: false,
      fallback: { motivo: 'consulte diretamente os dispositivos recuperados: lc214 art. 1º' },
    };

    const useCase = new ResponderPerguntaUseCase(grafoFake(estadoFinal));
    const resultado = await useCase.executar('pergunta', LIMITES);

    assert.equal(resultado.resposta, undefined);
    assert.equal(resultado.confianca, 0);
    assert.ok(resultado.fallback?.includes('lc214 art. 1º'));
  });

  it('caminho de erro: mapeia o erro de etapa registrado pelo grafo', async () => {
    const estadoFinal: EstadoGrafo = {
      ...criarEstadoInicial('pergunta', LIMITES),
      erro: { etapa: 'recuperacao', motivo: 'falha ao recuperar documentos', causa: new Error('índice indisponível') },
    };

    const useCase = new ResponderPerguntaUseCase(grafoFake(estadoFinal));
    const resultado = await useCase.executar('pergunta', LIMITES);

    assert.equal(resultado.erro?.etapa, 'recuperacao');
    assert.equal(resultado.confianca, 0);
  });

  it('confiança cai conforme mais reformulações/regenerações foram necessárias', async () => {
    const estadoFinal: EstadoGrafo = {
      ...criarEstadoInicial('pergunta', LIMITES),
      tentativas: [
        { pergunta: 'pergunta', resultados: resultados(0.9), avaliacao: { suficiente: false, motivo: 'x' } },
        { pergunta: 'reformulada', resultados: resultados(0.9), avaliacao: { suficiente: true, motivo: 'ok' } },
      ],
      regeneracoes: 1,
      resposta: 'resposta',
      citacoes: [{ norma: 'lc214', artigo: '1º' }],
      groundingAprovado: true,
    };

    const useCase = new ResponderPerguntaUseCase(grafoFake(estadoFinal));
    const resultado = await useCase.executar('pergunta', LIMITES);

    // score 0.9 - 1 reformulação (0.1) - 1 regeneração (0.1) = 0.7
    assert.ok(Math.abs(resultado.confianca - 0.7) < 1e-9);
  });
});
