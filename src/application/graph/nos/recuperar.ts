import type { ResultadoBusca } from '../../../domain/entities/DocumentoIndexado.js';
import type { EmbeddingProvider } from '../../../domain/ports/EmbeddingProvider.js';
import type { VectorStoreRepository } from '../../../domain/ports/VectorStoreRepository.js';

export interface ConfiguracaoRecuperacao {
  k: number;
  limiarSimilaridade: number;
}

/**
 * `vazia`: o índice não retornou nenhum documento (índice vazio, ou nada minimamente parecido).
 * `abaixo_do_limiar`: retornou documentos, mas nenhum atinge o limiar de similaridade configurado
 * — situação diferente de `vazia` porque há sinal de que o corpus tem *algo* relacionado, só não
 * o suficiente para confiar na resposta (RF-06).
 * `ok`: pelo menos um resultado atinge o limiar.
 */
export type StatusRecuperacao = 'vazia' | 'abaixo_do_limiar' | 'ok';

export interface ResultadoRecuperacao {
  resultados: ResultadoBusca[];
  status: StatusRecuperacao;
}

export function classificarRecuperacao(resultados: readonly ResultadoBusca[], limiarSimilaridade: number): StatusRecuperacao {
  if (resultados.length === 0) {
    return 'vazia';
  }

  const melhorScore = Math.max(...resultados.map((resultado) => resultado.score));
  return melhorScore < limiarSimilaridade ? 'abaixo_do_limiar' : 'ok';
}

export interface NoRecuperacao {
  executar(pergunta: string): Promise<ResultadoRecuperacao>;
}

/** Nó de recuperação do grafo: embeda a pergunta e busca os `k` documentos mais similares, sem
 * descartar score/metadados — a decisão do que fazer com `status` é de outro nó (avaliação). */
export class RecuperarNode implements NoRecuperacao {
  public constructor(
    private readonly embeddingProvider: EmbeddingProvider,
    private readonly vectorStore: VectorStoreRepository,
    private readonly config: ConfiguracaoRecuperacao,
  ) {
    if (!Number.isInteger(config.k) || config.k <= 0) {
      throw new Error(`configuração de recuperação inválida: k deve ser um inteiro positivo, recebido: ${config.k}`);
    }
    if (!Number.isFinite(config.limiarSimilaridade)) {
      throw new Error(
        `configuração de recuperação inválida: limiarSimilaridade deve ser um número válido, recebido: ${config.limiarSimilaridade}`,
      );
    }
  }

  public async executar(pergunta: string): Promise<ResultadoRecuperacao> {
    const embeddingConsulta = await this.embeddingProvider.embed(pergunta);
    const resultados = await this.vectorStore.buscar(embeddingConsulta, this.config.k);

    return { resultados, status: classificarRecuperacao(resultados, this.config.limiarSimilaridade) };
  }
}
