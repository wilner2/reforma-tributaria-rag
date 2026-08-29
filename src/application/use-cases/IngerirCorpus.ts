import type { DocumentoIndexado } from '../../domain/entities/DocumentoIndexado.js';
import { IndiceInexistenteError } from '../../domain/errors/ErrosIndice.js';
import type { EmbeddingProvider } from '../../domain/ports/EmbeddingProvider.js';
import type { VectorStoreRepository } from '../../domain/ports/VectorStoreRepository.js';
import type { LerEValidarCorpusUseCase, ResumoLeituraCorpus } from './LerEValidarCorpus.js';
import { normalizarParaEmbedding } from '../../domain/services/prepararEmbedding.js';

export interface ResumoIngestao extends ResumoLeituraCorpus {
  modeloEmbedding: string;
  modeloAnterior: string | undefined;
  modeloAlterado: boolean;
}

/**
 * Reconstrói o índice vetorial inteiro a cada execução (lê e valida o corpus, gera embedding
 * para cada chunk, grava o índice) — ingestão é sempre um rebuild completo, não um upsert
 * incremental. Isso é o que torna reexecutar `npm run ingest` sobre o mesmo corpus idempotente
 * por construção: mesma entrada e mesmo modelo sempre produzem o mesmo índice, sem risco de
 * duplicar documentos de execuções anteriores.
 */
export class IngerirCorpusUseCase {
  public constructor(
    private readonly leitorEValidador: LerEValidarCorpusUseCase,
    private readonly embeddingProvider: EmbeddingProvider,
    private readonly vectorStore: VectorStoreRepository,
    private readonly modeloEmbedding: string,
  ) {}

  public async executar(): Promise<ResumoIngestao> {
    const { chunks, versaoCorpus, resumo } = await this.leitorEValidador.executar();
    const modeloAnterior = await this.obterModeloDoIndiceExistente();

    const documentos: DocumentoIndexado[] = [];
    for (const chunk of chunks) {
      const embedding = await this.embeddingProvider.embed(normalizarParaEmbedding(chunk.texto));
      documentos.push({ ...chunk, embedding, versaoCorpus, modeloEmbedding: this.modeloEmbedding });
    }

    await this.vectorStore.salvar(documentos);

    return {
      ...resumo,
      modeloEmbedding: this.modeloEmbedding,
      modeloAnterior,
      modeloAlterado: modeloAnterior !== undefined && modeloAnterior !== this.modeloEmbedding,
    };
  }

  private async obterModeloDoIndiceExistente(): Promise<string | undefined> {
    try {
      const existentes = await this.vectorStore.carregar();
      return existentes[0]?.modeloEmbedding;
    } catch (erro) {
      if (erro instanceof IndiceInexistenteError) {
        return undefined;
      }
      throw erro;
    }
  }
}
