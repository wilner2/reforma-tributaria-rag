import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GrafoCorretivo, type NosDoGrafoCorretivo } from "../../../../src/application/graph/grafoCorretivo.js";
import type { AvaliacaoRelevancia } from "../../../../src/application/graph/estado.js";
import type { NoAvaliacaoRelevancia } from "../../../../src/application/graph/nos/avaliarRelevancia.js";
import type { NoGeracao, ResultadoGeracao } from "../../../../src/application/graph/nos/gerar.js";
import type { NoRecuperacao, ResultadoRecuperacao, StatusRecuperacao } from "../../../../src/application/graph/nos/recuperar.js";
import type { NoReformulacao } from "../../../../src/application/graph/nos/reformular.js";
import type { NoVerificacaoGrounding, ResultadoGrounding } from "../../../../src/application/graph/nos/verificarGrounding.js";
import type { DocumentoIndexado, ResultadoBusca } from "../../../../src/domain/entities/DocumentoIndexado.js";

function documento(identificador: string): DocumentoIndexado {
  return {
    identificador,
    norma: 'lc214',
    numeroArtigo: '1º',
    texto: 'texto',
    embedding: [1, 0],
    versaoCorpus: 'v1',
    modeloEmbedding: 'modelo-teste',
  };
}

function resultados(identificador = 'a'): ResultadoBusca[] {
  return [{ documento: documento(identificador), score: 0.9 }];
}

const LIMITES = { limiteReformulacoes: 2, limiteRegeneracoes: 1 };

const reformularSempre = (sufixo = 'reformulada'): NoReformulacao => ({
  executar: async (_original, tentativasAnteriores) => `${sufixo} ${tentativasAnteriores.length}`,
});

const recuperarComResultado = (resultado: ResultadoRecuperacao): NoRecuperacao => ({
  executar: async () => resultado,
});

const avaliarSempreSuficiente: NoAvaliacaoRelevancia = {
  executar: async () => ({ suficiente: true, motivo: 'ok' }),
};

const gerarSempreSuficiente: NoGeracao = {
  executar: async () => ({ suficiente: true, resposta: 'resposta', citacoes: [{ norma: 'lc214', artigo: '1º' }] }),
};

const groundingSempreAprovado: NoVerificacaoGrounding = {
  executar: async () => ({ suportado: true, trechosNaoSuportados: [] }),
};

function montar(nos: Partial<NosDoGrafoCorretivo>): GrafoCorretivo {
  return new GrafoCorretivo({
    reformular: nos.reformular ?? reformularSempre(),
    recuperar: nos.recuperar ?? recuperarComResultado({ resultados: resultados(), status: 'ok' }),
    avaliarRelevancia: nos.avaliarRelevancia ?? avaliarSempreSuficiente,
    gerar: nos.gerar ?? gerarSempreSuficiente,
    verificarGrounding: nos.verificarGrounding ?? groundingSempreAprovado,
  });
}

describe('GrafoCorretivo', () => {
  it('caminho de sucesso completo: recupera, avalia, gera e aprova grounding de primeira', async () => {
    let chamadasReformular = 0;
    const grafo = montar({
      reformular: { executar: async () => { chamadasReformular++; return 'não deveria ser chamado'; } },
    });

    const estado = await grafo.executar('o que é o IBS?', LIMITES);

    assert.equal(chamadasReformular, 0);
    assert.equal(estado.tentativas.length, 1);
    assert.equal(estado.tentativas[0]!.pergunta, 'o que é o IBS?');
    assert.equal(estado.resposta, 'resposta');
    assert.equal(estado.groundingAprovado, true);
    assert.equal(estado.fallback, undefined);
    assert.equal(estado.erro, undefined);
  });

  it('reformula até a avaliação ficar suficiente, dentro do limite', async () => {
    let chamadasAvaliar = 0;
    const grafo = montar({
      avaliarRelevancia: {
        executar: async (): Promise<AvaliacaoRelevancia> => {
          chamadasAvaliar++;
          return chamadasAvaliar < 2 ? { suficiente: false, motivo: 'insuficiente' } : { suficiente: true, motivo: 'ok' };
        },
      },
    });

    const estado = await grafo.executar('pergunta original', LIMITES);

    assert.equal(estado.tentativas.length, 2);
    assert.equal(estado.tentativas[0]!.pergunta, 'pergunta original');
    assert.equal(estado.tentativas[1]!.pergunta, 'reformulada 1');
    assert.equal(estado.resposta, 'resposta');
    assert.equal(estado.fallback, undefined);
  });

  it('cai em fallback após esgotar o limite de reformulações, sem reformular além disso', async () => {
    let chamadasReformular = 0;
    const grafo = montar({
      reformular: { executar: async () => { chamadasReformular++; return `reformulada ${chamadasReformular}`; } },
      avaliarRelevancia: { executar: async () => ({ suficiente: false, motivo: 'nunca é suficiente' }) },
    });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(chamadasReformular, LIMITES.limiteReformulacoes);
    assert.equal(estado.tentativas.length, LIMITES.limiteReformulacoes + 1);
    assert.ok(estado.fallback);
    assert.ok(estado.fallback!.motivo.includes('nunca é suficiente'));
    assert.equal(estado.resposta, undefined);
  });

  it('não chama avaliação de relevância quando a recuperação vem vazia', async () => {
    let chamadasAvaliar = 0;
    const grafo = montar({
      recuperar: recuperarComResultado({ resultados: [], status: 'vazia' as StatusRecuperacao }),
      avaliarRelevancia: { executar: async () => { chamadasAvaliar++; return { suficiente: true, motivo: 'não deveria ser chamado' }; } },
    });

    const estado = await grafo.executar('pergunta', { limiteReformulacoes: 0, limiteRegeneracoes: 1 });

    assert.equal(chamadasAvaliar, 0);
    assert.equal(estado.tentativas[0]!.avaliacao!.suficiente, false);
    assert.ok(estado.tentativas[0]!.avaliacao!.motivo.includes('recuperação vazia'));
    assert.ok(estado.fallback);
  });

  it('regenera quando a própria geração declara insuficiência, e se recupera numa tentativa seguinte', async () => {
    let chamadasGerar = 0;
    const grafo = montar({
      gerar: {
        executar: async (): Promise<ResultadoGeracao> => {
          chamadasGerar++;
          return chamadasGerar === 1
            ? { suficiente: false, resposta: '', citacoes: [] }
            : { suficiente: true, resposta: 'resposta boa', citacoes: [{ norma: 'lc214', artigo: '1º' }] };
        },
      },
    });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(chamadasGerar, 2);
    assert.equal(estado.resposta, 'resposta boa');
    assert.equal(estado.regeneracoes, 1);
    assert.equal(estado.fallback, undefined);
  });

  it('geração insuficiente esgota o limite de regenerações: fallback construído em código', async () => {
    let chamadasGerar = 0;
    let chamadasGrounding = 0;
    const grafo = montar({
      gerar: {
        executar: async (): Promise<ResultadoGeracao> => {
          chamadasGerar++;
          return { suficiente: false, resposta: 'não há evidência suficiente no corpus', citacoes: [] };
        },
      },
      verificarGrounding: { executar: async (): Promise<ResultadoGrounding> => { chamadasGrounding++; return { suportado: true, trechosNaoSuportados: [] }; } },
    });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(chamadasGerar, LIMITES.limiteRegeneracoes + 1);
    assert.equal(chamadasGrounding, 0);
    assert.ok(estado.fallback);
    assert.ok(estado.fallback!.motivo.includes('não há evidência suficiente no corpus'));
    assert.ok(estado.fallback!.motivo.includes('lc214 art. 1º'));
  });

  it('regenera após grounding reprovado, repassando os trechos não suportados para a próxima geração', async () => {
    let chamadasGerar = 0;
    const trechosRecebidos: (readonly string[])[] = [];
    let chamadasGrounding = 0;

    const grafo = montar({
      gerar: {
        executar: async (_pergunta, _resultados, trechosAnteriores = []): Promise<ResultadoGeracao> => {
          chamadasGerar++;
          trechosRecebidos.push(trechosAnteriores);
          return { suficiente: true, resposta: `resposta ${chamadasGerar}`, citacoes: [{ norma: 'lc214', artigo: '1º' }] };
        },
      },
      verificarGrounding: {
        executar: async (): Promise<ResultadoGrounding> => {
          chamadasGrounding++;
          return chamadasGrounding === 1
            ? { suportado: false, trechosNaoSuportados: ['afirmação sem base'] }
            : { suportado: true, trechosNaoSuportados: [] };
        },
      },
    });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(chamadasGerar, 2);
    assert.equal(estado.regeneracoes, 1);
    assert.equal(estado.groundingAprovado, true);
    assert.equal(estado.resposta, 'resposta 2');
    assert.deepEqual(trechosRecebidos[0], []);
    assert.deepEqual(trechosRecebidos[1], ['afirmação sem base']);
  });

  it('grounding reprovado esgota o limite de regenerações: fallback fixo, nunca texto do modelo', async () => {
    let chamadasGerar = 0;
    const grafo = montar({
      gerar: {
        executar: async (): Promise<ResultadoGeracao> => {
          chamadasGerar++;
          return { suficiente: true, resposta: `resposta ${chamadasGerar}`, citacoes: [{ norma: 'lc214', artigo: '1º' }] };
        },
      },
      verificarGrounding: { executar: async () => ({ suportado: false, trechosNaoSuportados: ['nunca suportado'] }) },
    });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(chamadasGerar, LIMITES.limiteRegeneracoes + 1);
    assert.equal(estado.groundingAprovado, false);
    assert.ok(estado.fallback);
    assert.ok(estado.fallback!.motivo.includes('lc214 art. 1º'));
    assert.ok(!estado.fallback!.motivo.includes('resposta 1'));
    assert.ok(!estado.fallback!.motivo.includes('resposta 2'));
    assert.equal(estado.resposta, undefined);
  });

  it('registra erro diagnosticável quando a reformulação falha, sem continuar o ciclo', async () => {
    const grafo = montar({
      avaliarRelevancia: { executar: async () => ({ suficiente: false, motivo: 'insuficiente' }) },
      reformular: { executar: async () => { throw new Error('ollama indisponível'); } },
    });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(estado.erro?.etapa, 'reformulacao');
    assert.equal(estado.tentativas.length, 1);
  });

  it('registra erro diagnosticável quando a recuperação falha', async () => {
    const grafo = montar({ recuperar: { executar: async () => { throw new Error('índice indisponível'); } } });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(estado.erro?.etapa, 'recuperacao');
    assert.equal(estado.tentativas.length, 0);
  });

  it('registra erro diagnosticável quando a avaliação de relevância falha', async () => {
    const grafo = montar({ avaliarRelevancia: { executar: async () => { throw new Error('resposta malformada'); } } });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(estado.erro?.etapa, 'avaliacao');
  });

  it('registra erro diagnosticável quando a geração falha', async () => {
    const grafo = montar({ gerar: { executar: async () => { throw new Error('ollama indisponível'); } } });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(estado.erro?.etapa, 'geracao');
  });

  it('registra erro diagnosticável quando a verificação de grounding falha', async () => {
    const grafo = montar({ verificarGrounding: { executar: async () => { throw new Error('resposta malformada'); } } });

    const estado = await grafo.executar('pergunta', LIMITES);

    assert.equal(estado.erro?.etapa, 'grounding');
  });
});
