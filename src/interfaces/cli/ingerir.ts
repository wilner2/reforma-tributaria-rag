import { join } from 'node:path';
import { IngerirCorpusUseCase } from '../../application/use-cases/IngerirCorpus.js';
import { LerEValidarCorpusUseCase } from '../../application/use-cases/LerEValidarCorpus.js';
import { ErroCorpus } from '../../domain/errors/ErrosCorpus.js';
import { ErroOllama } from '../../domain/errors/ErrosOllama.js';
import { config } from '../../infrastructure/config.js';
import { LeitorCorpusEmDisco } from '../../infrastructure/corpus/LeitorCorpusEmDisco.js';
import { OllamaEmbeddingProvider } from '../../infrastructure/ollama/OllamaEmbeddingProvider.js';
import { JsonVectorStoreRepository } from '../../infrastructure/vectorstore/JsonVectorStoreRepository.js';

async function main(): Promise<void> {
  const leitor = new LeitorCorpusEmDisco(config.corpusDir);
  const leitorEValidador = new LerEValidarCorpusUseCase(leitor);
  const embeddingProvider = new OllamaEmbeddingProvider(config.ollamaUrl, config.ollamaEmbeddingModel);
  const vectorStore = new JsonVectorStoreRepository(join(config.indiceVetorialDir, 'indice.json'));

  const ingerirCorpus = new IngerirCorpusUseCase(
    leitorEValidador,
    embeddingProvider,
    vectorStore,
    config.ollamaEmbeddingModel,
  );

  const resumo = await ingerirCorpus.executar();

  console.log(
    `Ingestão concluída: ${resumo.arquivosProcessados} arquivo(s), ${resumo.artigosExtraidos} artigo(s)/chunk(s), ${resumo.caracteresProcessados} caractere(s) processados.`,
  );
  console.log(
    `Modelo de embedding: ${resumo.modeloEmbedding}` +
      (resumo.modeloAlterado
        ? ` (diferente do modelo anterior "${resumo.modeloAnterior}" — índice reconstruído do zero)`
        : '.'),
  );
}

main().catch((erro: unknown) => {
  if (erro instanceof ErroCorpus || erro instanceof ErroOllama) {
    console.error(`Erro na ingestão: ${erro.message}`);
    process.exitCode = 1;
    return;
  }

  console.error('Erro inesperado durante a ingestão:', erro);
  process.exitCode = 1;
});
