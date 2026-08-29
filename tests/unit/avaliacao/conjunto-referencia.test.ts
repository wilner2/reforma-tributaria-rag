import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LerEValidarCorpusUseCase } from "../../../src/application/use-cases/LerEValidarCorpus.js";
import { LeitorCorpusEmDisco } from "../../../src/infrastructure/corpus/LeitorCorpusEmDisco.js";

const diretorioAtual = dirname(fileURLToPath(import.meta.url));

interface CitacaoEsperada {
  norma: string;
  artigo: string;
}

interface EntradaAvaliacao {
  id: string;
  comSuporte: boolean;
  citacoesEsperadas: CitacaoEsperada[];
}

function carregarConjunto(): EntradaAvaliacao[] {
  return JSON.parse(readFileSync(join(diretorioAtual, '..', '..', '..', 'avaliacao', 'conjunto-referencia.json'), 'utf-8')) as EntradaAvaliacao[];
}

describe('conjunto-referencia.json', () => {
  it('toda citação esperada corresponde a um chunk real do corpus atual (T-015 não pode citar o que não existe)', async () => {
    const conjunto = carregarConjunto();
    const leitor = new LeitorCorpusEmDisco(join(diretorioAtual, '..', '..', '..', 'corpus'));
    const resultado = await new LerEValidarCorpusUseCase(leitor).executar();
    const chavesExistentes = new Set(resultado.chunks.map((chunk) => `${chunk.norma}::${chunk.numeroArtigo}`));

    for (const item of conjunto) {
      if (!item.comSuporte) {
        assert.equal(item.citacoesEsperadas.length, 0, `${item.id}: comSuporte=false não deveria ter citacoesEsperadas`);
        continue;
      }

      assert.ok(item.citacoesEsperadas.length > 0, `${item.id}: comSuporte=true precisa de ao menos uma citação esperada`);
      for (const citacao of item.citacoesEsperadas) {
        assert.ok(
          chavesExistentes.has(`${citacao.norma}::${citacao.artigo}`),
          `${item.id}: citação ${citacao.norma} art. ${citacao.artigo} não existe nos chunks do corpus atual`,
        );
      }
    }
  });

  it('não tem ids duplicados', () => {
    const ids = carregarConjunto().map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it('perguntaRelacionada, quando presente, aponta para um id existente', () => {
    const conjunto = carregarConjunto();
    const ids = new Set(conjunto.map((item) => item.id));
    for (const item of conjunto as (EntradaAvaliacao & { perguntaRelacionada?: string })[]) {
      if (item.perguntaRelacionada !== undefined) {
        assert.ok(ids.has(item.perguntaRelacionada), `${item.id}: perguntaRelacionada "${item.perguntaRelacionada}" não existe`);
      }
    }
  });
});
