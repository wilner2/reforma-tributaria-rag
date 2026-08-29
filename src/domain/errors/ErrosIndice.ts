export class ErroIndice extends Error {}

export class IndiceInexistenteError extends ErroIndice {
  public constructor(caminho: string) {
    super(`índice vetorial não encontrado em "${caminho}" — rode "npm run ingest" antes`);
    this.name = 'IndiceInexistenteError';
  }
}
