import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calcularVersaoCorpus } from "../../../../src/domain/services/versaoCorpus.js";

describe('calcularVersaoCorpus', () => {
  it('é determinística para o mesmo conteúdo', () => {
    const arquivos = [
      { nomeArquivo: 'ec132.txt', conteudo: 'Art. 1º ...' },
      { nomeArquivo: 'lc214.txt', conteudo: 'Art. 1º ...' },
    ];

    assert.equal(calcularVersaoCorpus(arquivos), calcularVersaoCorpus(arquivos));
  });

  it('ignora a ordem em que os arquivos foram listados', () => {
    const a = { nomeArquivo: 'ec132.txt', conteudo: 'Art. 1º ...' };
    const b = { nomeArquivo: 'lc214.txt', conteudo: 'Art. 2º ...' };

    assert.equal(calcularVersaoCorpus([a, b]), calcularVersaoCorpus([b, a]));
  });

  it('muda quando o conteúdo de um arquivo muda', () => {
    const original = calcularVersaoCorpus([{ nomeArquivo: 'ec132.txt', conteudo: 'Art. 1º original.' }]);
    const alterado = calcularVersaoCorpus([{ nomeArquivo: 'ec132.txt', conteudo: 'Art. 1º alterado.' }]);

    assert.notEqual(original, alterado);
  });
});
