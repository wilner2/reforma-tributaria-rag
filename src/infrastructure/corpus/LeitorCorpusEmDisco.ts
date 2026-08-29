import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CorpusVazioError } from '../../domain/errors/ErrosCorpus.js';
import type { ArquivoCorpusBruto, LeitorCorpus } from '../../domain/ports/LeitorCorpus.js';

export class LeitorCorpusEmDisco implements LeitorCorpus {
  public constructor(private readonly diretorio: string) {}

  public async listar(): Promise<ArquivoCorpusBruto[]> {
    const entradas = await this.listarEntradas();
    const arquivosTxt = entradas.filter((entrada) => entrada.isFile() && entrada.name.toLowerCase().endsWith('.txt'));

    return Promise.all(
      arquivosTxt.map(async (entrada) => ({
        nomeArquivo: entrada.name,
        conteudo: await readFile(join(this.diretorio, entrada.name), 'utf-8'),
      })),
    );
  }

  private async listarEntradas() {
    try {
      return await readdir(this.diretorio, { withFileTypes: true });
    } catch (erro) {
      if (erro instanceof Error && 'code' in erro && erro.code === 'ENOENT') {
        throw new CorpusVazioError(`diretório "${this.diretorio}" não existe`);
      }
      throw erro;
    }
  }
}
