import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonVectorStoreRepository } from "../../../../src/infrastructure/vectorstore/JsonVectorStoreRepository.js";
import type { DocumentoIndexado } from "../../../../src/domain/entities/DocumentoIndexado.js";
import { IndiceInexistenteError } from "../../../../src/domain/errors/ErrosIndice.js";

function documento(identificador: string, embedding: number[]): DocumentoIndexado {
  return {
    identificador,
    norma: 'teste',
    numeroArtigo: '1º',
    texto: 'texto',
    embedding,
    versaoCorpus: 'v1',
    modeloEmbedding: 'modelo-teste',
  };
}

async function comDiretorioTemporario(usar: (diretorio: string) => Promise<void>): Promise<void> {
  const diretorio = await mkdtemp(join(tmpdir(), 'indice-teste-'));
  try {
    await usar(diretorio);
  } finally {
    await rm(diretorio, { recursive: true, force: true });
  }
}

describe('JsonVectorStoreRepository', () => {
  it('salva e recarrega os documentos (roundtrip)', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const repo = new JsonVectorStoreRepository(join(diretorio, 'indice.json'));
      const documentos = [documento('a', [1, 0]), documento('b', [0, 1])];

      await repo.salvar(documentos);
      const recarregados = await repo.carregar();

      assert.deepEqual(recarregados, documentos);
    });
  });

  it('índice vazio: salvar([]) e depois carregar() retorna lista vazia, não erro', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const repo = new JsonVectorStoreRepository(join(diretorio, 'indice.json'));
      await repo.salvar([]);
      assert.deepEqual(await repo.carregar(), []);
    });
  });

  it('lança IndiceInexistenteError ao carregar quando o arquivo nunca foi criado', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const repo = new JsonVectorStoreRepository(join(diretorio, 'indice.json'));
      await assert.rejects(() => repo.carregar(), IndiceInexistenteError);
    });
  });

  it('buscar() propaga IndiceInexistenteError quando não há índice ainda', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const repo = new JsonVectorStoreRepository(join(diretorio, 'indice.json'));
      await assert.rejects(() => repo.buscar([1, 0], 5), IndiceInexistenteError);
    });
  });

  it('buscar() delega para a busca por similaridade, respeitando k', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const repo = new JsonVectorStoreRepository(join(diretorio, 'indice.json'));
      await repo.salvar([documento('a', [1, 0]), documento('b', [0, 1]), documento('c', [1, 0])]);

      const resultado = await repo.buscar([1, 0], 2);

      assert.equal(resultado.length, 2);
      assert.equal(resultado[0]!.documento.identificador, 'a');
    });
  });

  it('cria o diretório do índice se ainda não existir', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const repo = new JsonVectorStoreRepository(join(diretorio, 'subpasta', 'indice.json'));
      await repo.salvar([documento('a', [1, 0])]);
      assert.deepEqual(await repo.carregar(), [documento('a', [1, 0])]);
    });
  });

  it('escrita atômica: não deixa arquivo temporário para trás após salvar com sucesso', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const repo = new JsonVectorStoreRepository(join(diretorio, 'indice.json'));
      await repo.salvar([documento('a', [1, 0])]);

      const arquivos = await readdir(diretorio);
      assert.deepEqual(arquivos, ['indice.json']);
    });
  });

  it('uma segunda gravação sobrescreve a primeira por completo (rebuild, não upsert)', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const repo = new JsonVectorStoreRepository(join(diretorio, 'indice.json'));
      await repo.salvar([documento('a', [1, 0]), documento('b', [0, 1])]);
      await repo.salvar([documento('c', [1, 1])]);

      const recarregados = await repo.carregar();
      assert.deepEqual(
        recarregados.map((d) => d.identificador),
        ['c'],
      );
    });
  });
});
