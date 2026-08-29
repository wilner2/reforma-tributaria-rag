import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { IngerirCorpusUseCase } from "../../../../src/application/use-cases/IngerirCorpus.js";
import { LerEValidarCorpusUseCase } from "../../../../src/application/use-cases/LerEValidarCorpus.js";
import type { DocumentoIndexado, ResultadoBusca } from "../../../../src/domain/entities/DocumentoIndexado.js";
import { IndiceInexistenteError } from "../../../../src/domain/errors/ErrosIndice.js";
import type { EmbeddingProvider } from "../../../../src/domain/ports/EmbeddingProvider.js";
import type { ArquivoCorpusBruto, LeitorCorpus } from "../../../../src/domain/ports/LeitorCorpus.js";
import type { VectorStoreRepository } from "../../../../src/domain/ports/VectorStoreRepository.js";

function leitorFake(arquivos: ArquivoCorpusBruto[]): LeitorCorpus {
  return { listar: async () => arquivos };
}

const embeddingProviderFake: EmbeddingProvider = {
  embed: async (texto) => [texto.length],
};

function vectorStoreFake(indiceExistente?: DocumentoIndexado[]): VectorStoreRepository & { salvos: DocumentoIndexado[] } {
  const salvos: DocumentoIndexado[] = [];
  return {
    salvos,
    salvar: async (documentos) => {
      salvos.push(...documentos);
    },
    carregar: async () => {
      if (indiceExistente === undefined) {
        throw new IndiceInexistenteError('indice-teste.json');
      }
      return indiceExistente;
    },
    buscar: async (): Promise<ResultadoBusca[]> => [],
  };
}

const CORPUS_VALIDO: ArquivoCorpusBruto[] = [
  { nomeArquivo: 'ec132.txt', conteudo: 'Art. 1º O IBS será instituído por lei complementar.' },
];

describe('IngerirCorpusUseCase', () => {
  it('gera embedding para cada chunk e persiste com versaoCorpus e modeloEmbedding', async () => {
    const leitorEValidador = new LerEValidarCorpusUseCase(leitorFake(CORPUS_VALIDO));
    const vectorStore = vectorStoreFake();
    const useCase = new IngerirCorpusUseCase(leitorEValidador, embeddingProviderFake, vectorStore, 'modelo-x');

    const resumo = await useCase.executar();

    assert.equal(vectorStore.salvos.length, 1);
    assert.equal(vectorStore.salvos[0]!.modeloEmbedding, 'modelo-x');
    assert.ok(vectorStore.salvos[0]!.versaoCorpus.length > 0);
    assert.deepEqual(vectorStore.salvos[0]!.embedding, [CORPUS_VALIDO[0]!.conteudo.length]);
    assert.equal(resumo.arquivosProcessados, 1);
    assert.equal(resumo.artigosExtraidos, 1);
    assert.equal(resumo.modeloEmbedding, 'modelo-x');
  });

  it('não indica mudança de modelo quando ainda não existe índice', async () => {
    const leitorEValidador = new LerEValidarCorpusUseCase(leitorFake(CORPUS_VALIDO));
    const useCase = new IngerirCorpusUseCase(leitorEValidador, embeddingProviderFake, vectorStoreFake(), 'modelo-x');

    const resumo = await useCase.executar();

    assert.equal(resumo.modeloAnterior, undefined);
    assert.equal(resumo.modeloAlterado, false);
  });

  it('não indica mudança de modelo quando o índice existente usa o mesmo modelo', async () => {
    const indiceExistente: DocumentoIndexado[] = [
      {
        identificador: 'ec132-art-1º',
        norma: 'ec132',
        numeroArtigo: '1º',
        texto: 'texto anterior',
        embedding: [1],
        versaoCorpus: 'versao-anterior',
        modeloEmbedding: 'modelo-x',
      },
    ];
    const leitorEValidador = new LerEValidarCorpusUseCase(leitorFake(CORPUS_VALIDO));
    const useCase = new IngerirCorpusUseCase(
      leitorEValidador,
      embeddingProviderFake,
      vectorStoreFake(indiceExistente),
      'modelo-x',
    );

    const resumo = await useCase.executar();

    assert.equal(resumo.modeloAlterado, false);
  });

  it('indica mudança de modelo quando o índice existente foi gerado com outro modelo', async () => {
    const indiceExistente: DocumentoIndexado[] = [
      {
        identificador: 'ec132-art-1º',
        norma: 'ec132',
        numeroArtigo: '1º',
        texto: 'texto anterior',
        embedding: [1],
        versaoCorpus: 'versao-anterior',
        modeloEmbedding: 'modelo-antigo',
      },
    ];
    const leitorEValidador = new LerEValidarCorpusUseCase(leitorFake(CORPUS_VALIDO));
    const useCase = new IngerirCorpusUseCase(
      leitorEValidador,
      embeddingProviderFake,
      vectorStoreFake(indiceExistente),
      'modelo-x',
    );

    const resumo = await useCase.executar();

    assert.equal(resumo.modeloAnterior, 'modelo-antigo');
    assert.equal(resumo.modeloAlterado, true);
  });

  it('reingestão sobre o mesmo corpus é idempotente (mesma contagem, mesmo resultado)', async () => {
    const vectorStore = vectorStoreFake();
    const modeloEmbedding = 'modelo-x';

    const primeira = await new IngerirCorpusUseCase(
      new LerEValidarCorpusUseCase(leitorFake(CORPUS_VALIDO)),
      embeddingProviderFake,
      vectorStore,
      modeloEmbedding,
    ).executar();

    const segunda = await new IngerirCorpusUseCase(
      new LerEValidarCorpusUseCase(leitorFake(CORPUS_VALIDO)),
      embeddingProviderFake,
      vectorStore,
      modeloEmbedding,
    ).executar();

    assert.equal(primeira.arquivosProcessados, segunda.arquivosProcessados);
    assert.equal(primeira.artigosExtraidos, segunda.artigosExtraidos);
    assert.equal(primeira.caracteresProcessados, segunda.caracteresProcessados);
    assert.equal(segunda.modeloAlterado, false);
  });
});
