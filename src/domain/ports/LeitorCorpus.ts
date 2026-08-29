export interface ArquivoCorpusBruto {
  nomeArquivo: string;
  conteudo: string;
}

export interface LeitorCorpus {
  listar(): Promise<ArquivoCorpusBruto[]>;
}
