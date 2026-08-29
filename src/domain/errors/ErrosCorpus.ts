import { NORMAS } from '../entities/Norma.js';

export class ErroCorpus extends Error {}

export class CorpusVazioError extends ErroCorpus {
  public constructor(motivo: string) {
    super(`corpus vazio ou não encontrado: ${motivo}`);
    this.name = 'CorpusVazioError';
  }
}

export class ArquivoVazioError extends ErroCorpus {
  public constructor(nomeArquivo: string) {
    super(`arquivo de corpus vazio: ${nomeArquivo}`);
    this.name = 'ArquivoVazioError';
  }
}

export class ArquivoSemArtigosError extends ErroCorpus {
  public constructor(nomeArquivo: string) {
    super(`nenhum artigo reconhecível em: ${nomeArquivo}`);
    this.name = 'ArquivoSemArtigosError';
  }
}

export class FonteAmbiguaError extends ErroCorpus {
  public constructor(nomeArquivo: string) {
    super(
      `não foi possível associar "${nomeArquivo}" a uma norma conhecida (${Object.keys(NORMAS).join(', ')})`,
    );
    this.name = 'FonteAmbiguaError';
  }
}
