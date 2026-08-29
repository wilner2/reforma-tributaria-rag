import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LerEValidarCorpusUseCase } from "../../../../src/application/use-cases/LerEValidarCorpus.js";
import type { ArquivoCorpusBruto, LeitorCorpus } from "../../../../src/domain/ports/LeitorCorpus.js";

function leitorFake(arquivos: ArquivoCorpusBruto[]): LeitorCorpus {
  return { listar: async () => arquivos };
}

const ARTIGO_VALIDO = 'Art. 1º O IBS será instituído por lei complementar.';

describe('LerEValidarCorpusUseCase', () => {
  it('lê e associa cada arquivo à norma pelo nome do arquivo', async () => {
    const useCase = new LerEValidarCorpusUseCase(
      leitorFake([
        { nomeArquivo: 'ec132.txt', conteudo: ARTIGO_VALIDO },
        { nomeArquivo: 'lc214.txt', conteudo: `${ARTIGO_VALIDO}\n\nArt. 2º O CBS incide sobre bens e serviços.` },
      ]),
    );

    const resultado = await useCase.executar();

    assert.equal(resultado.chunks.length, 3);
    assert.ok(resultado.chunks.every((chunk) => chunk.norma === 'ec132' || chunk.norma === 'lc214'));
    assert.deepEqual(resultado.resumo, {
      arquivosProcessados: 2,
      artigosExtraidos: 3,
      caracteresProcessados: ARTIGO_VALIDO.length + `${ARTIGO_VALIDO}\n\nArt. 2º O CBS incide sobre bens e serviços.`.length,
    });
  });

  it('rejeita quando não há nenhum arquivo no corpus', async () => {
    const useCase = new LerEValidarCorpusUseCase(leitorFake([]));
    await assert.rejects(() => useCase.executar(), /corpus vazio ou não encontrado/);
  });

  it('rejeita arquivo vazio', async () => {
    const useCase = new LerEValidarCorpusUseCase(leitorFake([{ nomeArquivo: 'ec132.txt', conteudo: '   ' }]));
    await assert.rejects(() => useCase.executar(), /arquivo de corpus vazio: ec132\.txt/);
  });

  it('rejeita arquivo sem artigos reconhecíveis', async () => {
    const useCase = new LerEValidarCorpusUseCase(
      leitorFake([{ nomeArquivo: 'ec132.txt', conteudo: 'texto qualquer sem estrutura legal' }]),
    );
    await assert.rejects(() => useCase.executar(), /nenhum artigo reconhecível em: ec132\.txt/);
  });

  it('rejeita arquivo cujo nome não corresponde a uma norma conhecida', async () => {
    const useCase = new LerEValidarCorpusUseCase(
      leitorFake([{ nomeArquivo: 'reforma-tributaria.txt', conteudo: ARTIGO_VALIDO }]),
    );
    await assert.rejects(() => useCase.executar(), /não foi possível associar "reforma-tributaria\.txt"/);
  });
});
