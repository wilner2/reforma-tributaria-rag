import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LeitorCorpusEmDisco } from "../../../../src/infrastructure/corpus/LeitorCorpusEmDisco.js";

async function comDiretorioTemporario(usar: (diretorio: string) => Promise<void>): Promise<void> {
  const diretorio = await mkdtemp(join(tmpdir(), 'corpus-teste-'));
  try {
    await usar(diretorio);
  } finally {
    await rm(diretorio, { recursive: true, force: true });
  }
}

describe('LeitorCorpusEmDisco', () => {
  it('lê apenas os arquivos .txt do diretório, ignorando outros arquivos', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      await writeFile(join(diretorio, 'ec132.txt'), 'Art. 1º conteúdo.');
      await writeFile(join(diretorio, 'lc214.txt'), 'Art. 2º conteúdo.');
      await writeFile(join(diretorio, 'README.md'), 'não é corpus');

      const arquivos = await new LeitorCorpusEmDisco(diretorio).listar();

      assert.equal(arquivos.length, 2);
      assert.deepEqual(
        arquivos.map((arquivo) => arquivo.nomeArquivo).sort(),
        ['ec132.txt', 'lc214.txt'],
      );
    });
  });

  it('retorna lista vazia para diretório existente sem arquivos .txt', async () => {
    await comDiretorioTemporario(async (diretorio) => {
      const arquivos = await new LeitorCorpusEmDisco(diretorio).listar();
      assert.deepEqual(arquivos, []);
    });
  });

  it('rejeita com erro claro quando o diretório não existe', async () => {
    const leitor = new LeitorCorpusEmDisco(join(tmpdir(), 'corpus-inexistente-xyz'));
    await assert.rejects(() => leitor.listar(), /corpus vazio ou não encontrado/);
  });
});
