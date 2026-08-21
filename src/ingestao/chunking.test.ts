import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dividirEmArtigos } from './chunking.js';

describe('dividirEmArtigos', () => {
  it('divide o texto em um chunk por artigo', () => {
    const texto = `
Art. 1º O IBS será instituído por lei complementar.
§ 1º Parágrafo único do artigo 1.

Art. 2º O CBS incide sobre operações com bens e serviços.
I - bens materiais;
II - bens imateriais.

Art. 3º Fica revogada a legislação anterior no que for incompatível.
`;

    const chunks = dividirEmArtigos('lc214', texto);

    assert.equal(chunks.length, 3);
    assert.equal(chunks[0]!.numeroArtigo, '1º');
    assert.equal(chunks[0]!.identificador, 'lc214-art-1º');
    assert.ok(chunks[0]!.texto.includes('IBS será instituído'));
    assert.ok(chunks[0]!.texto.includes('Parágrafo único'));
    assert.ok(!chunks[0]!.texto.includes('CBS incide'));

    assert.equal(chunks[1]!.numeroArtigo, '2º');
    assert.ok(chunks[1]!.texto.includes('bens imateriais'));

    assert.equal(chunks[2]!.numeroArtigo, '3º');
    assert.ok(chunks[2]!.texto.includes('revogada'));
  });

  it('retorna lista vazia para texto sem artigos', () => {
    assert.deepEqual(dividirEmArtigos('teste', 'Texto qualquer sem estrutura legal.'), []);
  });
});
