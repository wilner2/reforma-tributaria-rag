import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GrafoCorretivo } from '../../application/graph/grafoCorretivo.js';
import { AvaliarRelevanciaNode } from '../../application/graph/nos/avaliarRelevancia.js';
import { GerarNode } from '../../application/graph/nos/gerar.js';
import { RecuperarNode } from '../../application/graph/nos/recuperar.js';
import { ReformularNode } from '../../application/graph/nos/reformular.js';
import { VerificarGroundingNode } from '../../application/graph/nos/verificarGrounding.js';
import { AvaliarConjuntoReferenciaUseCase, type ItemReferencia } from '../../application/use-cases/AvaliarConjuntoReferencia.js';
import { ResponderPerguntaUseCase } from '../../application/use-cases/ResponderPergunta.js';
import { config } from '../../infrastructure/config.js';
import { ClaudeChatProvider } from '../../infrastructure/claude/ClaudeChatProvider.js';
import { OllamaEmbeddingProvider } from '../../infrastructure/ollama/OllamaEmbeddingProvider.js';
import { JsonVectorStoreRepository } from '../../infrastructure/vectorstore/JsonVectorStoreRepository.js';

const diretorioAtual = dirname(fileURLToPath(import.meta.url));
const CAMINHO_CONJUNTO_REFERENCIA = join(diretorioAtual, '..', '..', '..', 'avaliacao', 'conjunto-referencia.json');
const CAMINHO_RELATORIO = join(diretorioAtual, '..', '..', '..', 'avaliacao', 'relatorios', 'ultimo-relatorio.json');

function formatarPercentual(valor: number): string {
  return `${(valor * 100).toFixed(1)}%`;
}

async function main(): Promise<void> {
  const itens: ItemReferencia[] = JSON.parse(await readFile(CAMINHO_CONJUNTO_REFERENCIA, 'utf-8'));

  const embeddingProvider = new OllamaEmbeddingProvider(config.ollamaUrl, config.ollamaEmbeddingModel);
  const chatProvider = new ClaudeChatProvider(config.claudeModel);
  const vectorStore = new JsonVectorStoreRepository(join(config.indiceVetorialDir, 'indice.json'));

  const responderPergunta = new ResponderPerguntaUseCase(
    new GrafoCorretivo({
      reformular: new ReformularNode(chatProvider),
      recuperar: new RecuperarNode(embeddingProvider, vectorStore, config.recuperacao),
      avaliarRelevancia: new AvaliarRelevanciaNode(chatProvider),
      gerar: new GerarNode(chatProvider),
      verificarGrounding: new VerificarGroundingNode(chatProvider),
    }),
  );

  console.log(`Executando ${itens.length} pergunta(s) do conjunto de referência...\n`);

  const avaliar = new AvaliarConjuntoReferenciaUseCase({
    executar: async (pergunta, limites) => {
      const resultado = await responderPergunta.executar(pergunta, limites);
      const status = resultado.erro ? 'ERRO' : resultado.fallback ? 'FALLBACK' : 'OK';
      console.log(`[${status}] ${pergunta}`);
      return resultado;
    },
  });

  const relatorio = await avaliar.executar(itens, config.limites);

  const contexto = {
    executadoEm: new Date().toISOString(),
    modeloEmbedding: config.ollamaEmbeddingModel,
    modeloChat: config.claudeModel,
    corpusDir: config.corpusDir,
    indiceVetorialDir: config.indiceVetorialDir,
    ...config.recuperacao,
    ...config.limites,
  };

  const m = relatorio.metricas;
  console.log('\n=== Métricas ===');
  console.log(`Total de perguntas: ${m.totalItens}`);
  console.log(`Recuperação da fonte correta: ${formatarPercentual(m.recuperacaoDaFonteCorreta)} (base: ${m.totalComSuporte} pergunta(s) com suporte esperado)`);
  console.log(`Precisão de citação: ${formatarPercentual(m.precisaoDeCitacao)} (base: ${m.totalComSuporte} pergunta(s) com suporte esperado)`);
  console.log(`Taxa de grounding aprovado (sem regeneração): ${formatarPercentual(m.taxaDeGroundingAprovado)} (base: ${m.totalRespostasGeradas} resposta(s) gerada(s))`);
  console.log(`Respostas indevidamente assertivas: ${m.respostasIndevidamenteAssertivas}`);
  console.log(`Falhas de sistema: ${m.falhasDeSistema}`);
  console.log(`\nModelo de embedding: ${contexto.modeloEmbedding} | Modelo de chat: ${contexto.modeloChat}`);
  console.log(`Corpus: ${contexto.corpusDir} | Índice: ${contexto.indiceVetorialDir}`);

  const relatorioParaArquivo = {
    contexto,
    metricas: relatorio.metricas,
    itens: relatorio.itens.map((item) => ({
      id: item.id,
      categoria: item.categoria,
      comSuporte: item.comSuporte,
      fonteRecuperadaCorreta: item.fonteRecuperadaCorreta,
      citacaoCorreta: item.citacaoCorreta,
      groundingAprovadoSemRegeneracao: item.groundingAprovadoSemRegeneracao,
      respostaIndevidamenteAssertiva: item.respostaIndevidamenteAssertiva,
      falhaSistema: item.falhaSistema,
      resposta: item.resultado.resposta,
      fallback: item.resultado.fallback,
      erro: item.resultado.erro,
      citacoes: item.resultado.citacoes,
      documentosRecuperados: item.resultado.documentosRecuperados.map((resultado) => ({
        identificador: resultado.documento.identificador,
        norma: resultado.documento.norma,
        numeroArtigo: resultado.documento.numeroArtigo,
        score: resultado.score,
      })),
      tentativas: item.resultado.tentativas,
      regeneracoes: item.resultado.regeneracoes,
      confianca: item.resultado.confianca,
    })),
  };

  await mkdir(dirname(CAMINHO_RELATORIO), { recursive: true });
  await writeFile(CAMINHO_RELATORIO, JSON.stringify(relatorioParaArquivo, null, 2));
  console.log(`\nRelatório completo salvo em: ${CAMINHO_RELATORIO}`);
}

main().catch((erro: unknown) => {
  console.error('Erro ao executar a avaliação:', erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
});
