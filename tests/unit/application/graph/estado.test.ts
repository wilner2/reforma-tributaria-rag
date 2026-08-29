import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  criarEstadoInicial,
  limiteDeReformulacoesAtingido,
  limiteDeRegeneracoesAtingido,
  ultimaTentativa,
  type EstadoGrafo,
} from "../../../../src/application/graph/estado.js";

const LIMITES = { limiteReformulacoes: 2, limiteRegeneracoes: 1 };

describe('criarEstadoInicial', () => {
  it('cria estado inicial com tentativas e citações vazias', () => {
    const estado = criarEstadoInicial('o que é o IBS?', LIMITES);

    assert.equal(estado.perguntaOriginal, 'o que é o IBS?');
    assert.deepEqual(estado.tentativas, []);
    assert.deepEqual(estado.citacoes, []);
    assert.equal(estado.regeneracoes, 0);
    assert.equal(estado.resposta, undefined);
    assert.equal(estado.erro, undefined);
    assert.equal(estado.fallback, undefined);
  });

  it('rejeita limiteReformulacoes negativo', () => {
    assert.throws(() => criarEstadoInicial('pergunta', { limiteReformulacoes: -1, limiteRegeneracoes: 1 }));
  });

  it('rejeita limiteRegeneracoes negativo', () => {
    assert.throws(() => criarEstadoInicial('pergunta', { limiteReformulacoes: 1, limiteRegeneracoes: -1 }));
  });

  it('rejeita limites não inteiros', () => {
    assert.throws(() => criarEstadoInicial('pergunta', { limiteReformulacoes: 1.5, limiteRegeneracoes: 1 }));
  });

  it('aceita limite zero (nenhuma reformulação/regeneração permitida)', () => {
    const estado = criarEstadoInicial('pergunta', { limiteReformulacoes: 0, limiteRegeneracoes: 0 });
    assert.equal(estado.limites.limiteReformulacoes, 0);
  });
});

describe('limiteDeReformulacoesAtingido', () => {
  it('não atingido com tentativas dentro do limite', () => {
    const estado: EstadoGrafo = {
      ...criarEstadoInicial('pergunta', LIMITES),
      tentativas: [{ pergunta: 'pergunta', resultados: [] }],
    };
    assert.equal(limiteDeReformulacoesAtingido(estado), false);
  });

  it('atingido quando tentativas excedem limiteReformulacoes + 1 (original + reformulações)', () => {
    const estado: EstadoGrafo = {
      ...criarEstadoInicial('pergunta', LIMITES),
      tentativas: [
        { pergunta: 'pergunta', resultados: [] },
        { pergunta: 'reformulada 1', resultados: [] },
        { pergunta: 'reformulada 2', resultados: [] },
        { pergunta: 'reformulada 3', resultados: [] },
      ],
    };
    assert.equal(limiteDeReformulacoesAtingido(estado), true);
  });
});

describe('limiteDeRegeneracoesAtingido', () => {
  it('respeita o limite configurado', () => {
    const estado: EstadoGrafo = { ...criarEstadoInicial('pergunta', LIMITES), regeneracoes: 1 };
    assert.equal(limiteDeRegeneracoesAtingido(estado), false);

    const estadoExcedido: EstadoGrafo = { ...criarEstadoInicial('pergunta', LIMITES), regeneracoes: 2 };
    assert.equal(limiteDeRegeneracoesAtingido(estadoExcedido), true);
  });
});

describe('ultimaTentativa', () => {
  it('retorna undefined quando não há tentativas', () => {
    assert.equal(ultimaTentativa(criarEstadoInicial('pergunta', LIMITES)), undefined);
  });

  it('retorna a tentativa mais recente', () => {
    const estado: EstadoGrafo = {
      ...criarEstadoInicial('pergunta', LIMITES),
      tentativas: [
        { pergunta: 'primeira', resultados: [] },
        { pergunta: 'segunda', resultados: [] },
      ],
    };
    assert.equal(ultimaTentativa(estado)!.pergunta, 'segunda');
  });
});
