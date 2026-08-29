import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GerarNode } from "../../../../../src/application/graph/nos/gerar.js";
import type { DocumentoIndexado, ResultadoBusca } from "../../../../../src/domain/entities/DocumentoIndexado.js";
import type { ChatProvider } from "../../../../../src/domain/ports/ChatProvider.js";

function documento(norma: string, numeroArtigo: string, texto: string): DocumentoIndexado {
  return {
    identificador: `${norma}-art-${numeroArtigo}`,
    norma,
    numeroArtigo,
    texto,
    embedding: [1, 0],
    versaoCorpus: 'v1',
    modeloEmbedding: 'modelo-teste',
  };
}

function chatProviderFake(resposta: string): ChatProvider {
  return { chat: async () => resposta };
}

const RESULTADOS: ResultadoBusca[] = [
  { documento: documento('lc214', '1º', 'O IBS será instituído por lei complementar.'), score: 0.9 },
];

describe('GerarNode', () => {
  it('retorna resposta e citações quando o modelo cita um artigo efetivamente recuperado', async () => {
    const provider = chatProviderFake(
      JSON.stringify({
        suficiente: true,
        resposta: 'O IBS é instituído por lei complementar, conforme art. 1º da LC 214/2025.',
        citacoes: [{ norma: 'lc214', artigo: '1º' }],
      }),
    );

    const node = new GerarNode(provider);
    const resultado = await node.executar('o que é o IBS?', RESULTADOS);

    assert.equal(resultado.suficiente, true);
    assert.equal(resultado.citacoes.length, 1);
    assert.equal(resultado.citacoes[0]!.norma, 'lc214');
    assert.equal(resultado.citacoes[0]!.artigo, '1º');
  });

  it('preserva parágrafo/inciso/alínea quando o modelo os informa', async () => {
    const provider = chatProviderFake(
      JSON.stringify({
        suficiente: true,
        resposta: 'resposta',
        citacoes: [{ norma: 'lc214', artigo: '1º', paragrafo: '1º', inciso: 'I' }],
      }),
    );

    const node = new GerarNode(provider);
    const resultado = await node.executar('pergunta', RESULTADOS);

    assert.equal(resultado.citacoes[0]!.paragrafo, '1º');
    assert.equal(resultado.citacoes[0]!.inciso, 'I');
    assert.equal(resultado.citacoes[0]!.alinea, undefined);
  });

  it('descarta citação para artigo que não está entre os documentos recuperados', async () => {
    const provider = chatProviderFake(
      JSON.stringify({
        suficiente: true,
        resposta: 'resposta citando algo inventado',
        citacoes: [{ norma: 'lc214', artigo: '999º' }],
      }),
    );

    const node = new GerarNode(provider);
    const resultado = await node.executar('pergunta', RESULTADOS);

    assert.equal(resultado.suficiente, false);
    assert.equal(resultado.citacoes.length, 0);
    assert.match(resultado.resposta, /não há evidência suficiente/i);
  });

  it('trata como insuficiente quando o modelo não retorna nenhuma citação, mesmo dizendo suficiente:true', async () => {
    const provider = chatProviderFake(
      JSON.stringify({ suficiente: true, resposta: 'resposta sem base', citacoes: [] }),
    );

    const node = new GerarNode(provider);
    const resultado = await node.executar('pergunta', RESULTADOS);

    assert.equal(resultado.suficiente, false);
    assert.match(resultado.resposta, /não há evidência suficiente/i);
  });

  it('respeita a insuficiência declarada pelo modelo', async () => {
    const provider = chatProviderFake(
      JSON.stringify({ suficiente: false, resposta: 'não encontrei a alíquota específica', citacoes: [] }),
    );

    const node = new GerarNode(provider);
    const resultado = await node.executar('qual a alíquota exata?', RESULTADOS);

    assert.equal(resultado.suficiente, false);
  });

  it('lança erro claro quando a resposta não é JSON válido', async () => {
    const node = new GerarNode(chatProviderFake('não é json'));
    await assert.rejects(() => node.executar('pergunta', RESULTADOS), /não é JSON válido/);
  });

  it('lança erro claro quando falta campo obrigatório', async () => {
    const node = new GerarNode(chatProviderFake(JSON.stringify({ resposta: 'x', citacoes: [] })));
    await assert.rejects(() => node.executar('pergunta', RESULTADOS), /formato inesperado/);
  });

  it('descarta (sem lançar erro) uma citação sem norma/artigo, em vez de derrubar a resposta inteira', async () => {
    // Achado real de e2e (T-018): llama3.1 às vezes quebra uma citação composta em dois itens da
    // lista — um válido, outro só com "paragrafo" (sem norma/artigo). Um item malformado deve ser
    // descartado, não travar toda a geração.
    const node = new GerarNode(
      chatProviderFake(
        JSON.stringify({
          suficiente: true,
          resposta: 'x',
          citacoes: [{ norma: 'lc214', artigo: '1º' }, { paragrafo: 'único' }],
        }),
      ),
    );

    const resultado = await node.executar('pergunta', RESULTADOS);

    assert.equal(resultado.citacoes.length, 1);
    assert.equal(resultado.citacoes[0]!.norma, 'lc214');
  });

  it('trata como insuficiente quando a única citação retornada está malformada', async () => {
    const node = new GerarNode(
      chatProviderFake(JSON.stringify({ suficiente: true, resposta: 'x', citacoes: [{ artigo: '1º' }] })),
    );

    const resultado = await node.executar('pergunta', RESULTADOS);

    assert.equal(resultado.suficiente, false);
    assert.equal(resultado.citacoes.length, 0);
    assert.match(resultado.resposta, /não há evidência suficiente/i);
  });
});
