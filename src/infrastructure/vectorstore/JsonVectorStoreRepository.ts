import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { DocumentoIndexado, ResultadoBusca } from '../../domain/entities/DocumentoIndexado.js';
import { IndiceInexistenteError } from '../../domain/errors/ErrosIndice.js';
import type { VectorStoreRepository } from '../../domain/ports/VectorStoreRepository.js';
import { buscarMaisSimilares } from '../../domain/services/buscaVetorial.js';

export class JsonVectorStoreRepository implements VectorStoreRepository {
  public constructor(private readonly caminho: string) {}

  public async salvar(documentos: readonly DocumentoIndexado[]): Promise<void> {
    await mkdir(dirname(this.caminho), { recursive: true });

    // Escrita atômica: grava num arquivo temporário no mesmo diretório e troca de nome só no
    // final — uma falha no meio da escrita nunca deixa `this.caminho` truncado/corrompido,
    // porque `rename` no mesmo filesystem é atômico.
    const caminhoTemporario = `${this.caminho}.${randomUUID()}.tmp`;
    await writeFile(caminhoTemporario, JSON.stringify(documentos));
    await rename(caminhoTemporario, this.caminho);
  }

  public async carregar(): Promise<DocumentoIndexado[]> {
    try {
      const conteudo = await readFile(this.caminho, 'utf-8');
      return JSON.parse(conteudo) as DocumentoIndexado[];
    } catch (erro) {
      if (erro instanceof Error && 'code' in erro && erro.code === 'ENOENT') {
        throw new IndiceInexistenteError(this.caminho);
      }
      throw erro;
    }
  }

  public async buscar(embeddingConsulta: number[], k: number): Promise<ResultadoBusca[]> {
    return buscarMaisSimilares(await this.carregar(), embeddingConsulta, k);
  }
}
