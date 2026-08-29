import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dividirEmArtigos } from "../../../../src/domain/services/chunking.js";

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
    assert.equal(chunks[0]!.norma, 'lc214');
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

  it('preserva parágrafo, inciso e alínea dentro do mesmo chunk do artigo', () => {
    const texto = `
Art. 5º O IBS observará o seguinte:
§ 1º Regra geral de não cumulatividade.
§ 2º Exceções previstas em lei complementar.
I - operações imunes;
II - operações com regime específico:
a) cesta básica nacional de alimentos;
b) serviços de saúde.

Art. 6º Disposição seguinte, sem relação com o artigo anterior.
`;

    const chunks = dividirEmArtigos('lc214', texto);

    assert.equal(chunks.length, 2);
    const artigo5 = chunks[0]!;
    assert.equal(artigo5.numeroArtigo, '5º');
    assert.ok(artigo5.texto.includes('§ 1º Regra geral'));
    assert.ok(artigo5.texto.includes('§ 2º Exceções'));
    assert.ok(artigo5.texto.includes('I - operações imunes'));
    assert.ok(artigo5.texto.includes('a) cesta básica nacional de alimentos'));
    assert.ok(artigo5.texto.includes('b) serviços de saúde'));
    assert.ok(!artigo5.texto.includes('Disposição seguinte'));
  });

  it('reconhece numeração especial de artigo com sufixo de letra (ex.: 1º-A)', () => {
    const texto = `
Art. 1º Artigo original.

Art. 1º-A. Artigo incluído posteriormente por emenda.

Art. 2º Próximo artigo.
`;

    const chunks = dividirEmArtigos('ec132', texto);

    assert.equal(chunks.length, 3);
    assert.equal(chunks[0]!.numeroArtigo, '1º');
    assert.equal(chunks[1]!.numeroArtigo, '1º-A');
    assert.equal(chunks[1]!.identificador, 'ec132-art-1º-A');
    assert.ok(chunks[1]!.texto.includes('incluído posteriormente'));
    assert.equal(chunks[2]!.numeroArtigo, '2º');
  });

  it('extrai o preâmbulo como chunk próprio, sem misturá-lo ao primeiro artigo', () => {
    const texto = `Institui o Imposto sobre Bens e Serviços e dá outras providências.

Art. 1º O IBS incide sobre operações com bens e serviços.
`;

    const chunks = dividirEmArtigos('lc214', texto);

    assert.equal(chunks.length, 2);
    assert.equal(chunks[0]!.numeroArtigo, 'preambulo');
    assert.equal(chunks[0]!.identificador, 'lc214-art-preambulo');
    assert.ok(chunks[0]!.texto.includes('Institui o Imposto'));
    assert.ok(!chunks[0]!.texto.includes('IBS incide'));

    assert.equal(chunks[1]!.numeroArtigo, '1º');
    assert.ok(chunks[1]!.texto.includes('IBS incide'));
  });

  it('extrai anexos com rótulo como chunks próprios, separados do último artigo', () => {
    const texto = `
Art. 9º Fica instituída a cesta básica nacional de alimentos, nos termos do Anexo I.

ANEXO I

PRODUTOS DA CESTA BÁSICA NACIONAL DE ALIMENTOS

1. Arroz
2. Feijão
`;

    const chunks = dividirEmArtigos('lc214', texto);

    assert.equal(chunks.length, 2);
    assert.equal(chunks[0]!.numeroArtigo, '9º');
    assert.ok(!chunks[0]!.texto.includes('PRODUTOS DA CESTA'));

    assert.equal(chunks[1]!.numeroArtigo, 'anexo-I');
    assert.equal(chunks[1]!.identificador, 'lc214-art-anexo-I');
    assert.ok(chunks[1]!.texto.includes('PRODUTOS DA CESTA'));
    assert.ok(chunks[1]!.texto.includes('Feijão'));
  });

  it('extrai anexo sem rótulo identificável como chunk "anexo"', () => {
    const texto = `
Art. 1º Artigo qualquer.

ANEXO

Lista de itens.
`;

    const chunks = dividirEmArtigos('ec132', texto);

    assert.equal(chunks.length, 2);
    assert.equal(chunks[1]!.numeroArtigo, 'anexo');
  });

  it('subdivide um artigo grande demais nas fronteiras de parágrafo, mantendo o mesmo numeroArtigo', () => {
    const paragrafo = (rotulo: string) => `${rotulo} ${'texto de exemplo repetido para simular um parágrafo longo. '.repeat(80)}`;
    const texto = `
Art. 500 Artigo excepcionalmente longo.
${paragrafo('§ 1º')}
${paragrafo('§ 2º')}
${paragrafo('§ 3º')}

Art. 501 Próximo artigo, pequeno.
`;

    const chunks = dividirEmArtigos('lc214', texto);
    const partesDoArt500 = chunks.filter((chunk) => chunk.numeroArtigo === '500');

    assert.ok(partesDoArt500.length > 1);
    assert.ok(partesDoArt500.every((chunk) => chunk.texto.length <= 4000));
    assert.ok(partesDoArt500.every((chunk) => chunk.norma === 'lc214'));
    assert.ok(partesDoArt500[0]!.identificador.endsWith('-parte-1'));
    assert.ok(partesDoArt500.some((chunk) => chunk.texto.includes('§ 2º')));

    const art501 = chunks.find((chunk) => chunk.numeroArtigo === '501');
    assert.ok(art501);
    assert.equal(art501!.identificador, 'lc214-art-501');
  });

  it('mantém só a redação mais recente quando o mesmo artigo aparece duas vezes (texto compilado)', () => {
    const texto = `
Art. 28. Redação original do artigo.

I - regra original.

Art. 28. Redação dada pela Lei Complementar nº 227, de 2026.

I - regra nova.

Art. 29. Próximo artigo, sem alteração.
`;

    const chunks = dividirEmArtigos('lc214', texto);
    const versoesDoArt28 = chunks.filter((chunk) => chunk.numeroArtigo === '28');

    assert.equal(versoesDoArt28.length, 1);
    assert.ok(versoesDoArt28[0]!.texto.includes('Redação dada pela Lei Complementar nº 227'));
    assert.ok(!versoesDoArt28[0]!.texto.includes('Redação original'));

    assert.ok(chunks.some((chunk) => chunk.numeroArtigo === '29'));
  });

  it('subdivide por tamanho quando o trecho grande não tem marcador de parágrafo/inciso', () => {
    const linhaLonga = 'x'.repeat(500);
    const texto = `
Art. 9999 ${Array.from({ length: 20 }, () => linhaLonga).join('\n')}

Art. 10000 Próximo.
`;

    const chunks = dividirEmArtigos('lc214', texto);
    const partes = chunks.filter((chunk) => chunk.numeroArtigo === '9999');

    assert.ok(partes.length > 1);
    assert.ok(partes.every((chunk) => chunk.texto.length <= 4000));
  });
});
