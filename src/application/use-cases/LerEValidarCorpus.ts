import type { ArtigoChunk } from '../../domain/entities/ArtigoChunk.js';
import { NORMAS } from '../../domain/entities/Norma.js';
import {
  ArquivoSemArtigosError,
  ArquivoVazioError,
  CorpusVazioError,
  FonteAmbiguaError,
} from '../../domain/errors/ErrosCorpus.js';
import type { LeitorCorpus } from '../../domain/ports/LeitorCorpus.js';
import { dividirEmArtigos } from '../../domain/services/chunking.js';
import { calcularVersaoCorpus } from '../../domain/services/versaoCorpus.js';

export interface ResumoLeituraCorpus {
  arquivosProcessados: number;
  artigosExtraidos: number;
  caracteresProcessados: number;
}

export interface ResultadoLeituraCorpus {
  chunks: ArtigoChunk[];
  versaoCorpus: string;
  resumo: ResumoLeituraCorpus;
}

export class LerEValidarCorpusUseCase {
  public constructor(private readonly leitor: LeitorCorpus) {}

  public async executar(): Promise<ResultadoLeituraCorpus> {
    const arquivos = await this.leitor.listar();

    if (arquivos.length === 0) {
      throw new CorpusVazioError('nenhum arquivo .txt encontrado no diretório de corpus configurado');
    }

    const chunks: ArtigoChunk[] = [];
    let caracteresProcessados = 0;

    for (const arquivo of arquivos) {
      if (arquivo.conteudo.trim().length === 0) {
        throw new ArquivoVazioError(arquivo.nomeArquivo);
      }

      const norma = resolverNorma(arquivo.nomeArquivo);
      const chunksDoArquivo = dividirEmArtigos(norma, arquivo.conteudo);

      if (chunksDoArquivo.length === 0) {
        throw new ArquivoSemArtigosError(arquivo.nomeArquivo);
      }

      chunks.push(...chunksDoArquivo);
      caracteresProcessados += arquivo.conteudo.length;
    }

    return {
      chunks,
      versaoCorpus: calcularVersaoCorpus(arquivos),
      resumo: {
        arquivosProcessados: arquivos.length,
        artigosExtraidos: chunks.length,
        caracteresProcessados,
      },
    };
  }
}

function resolverNorma(nomeArquivo: string): string {
  const identificador = nomeArquivo.replace(/\.txt$/i, '').toLowerCase();
  if (!(identificador in NORMAS)) {
    throw new FonteAmbiguaError(nomeArquivo);
  }
  return identificador;
}
