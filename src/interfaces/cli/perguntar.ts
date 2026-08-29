import { join } from 'node:path';
import { GrafoCorretivo } from '../../application/graph/grafoCorretivo.js';
import { AvaliarRelevanciaNode } from '../../application/graph/nos/avaliarRelevancia.js';
import { GerarNode } from '../../application/graph/nos/gerar.js';
import { RecuperarNode } from '../../application/graph/nos/recuperar.js';
import { ReformularNode } from '../../application/graph/nos/reformular.js';
import { VerificarGroundingNode } from '../../application/graph/nos/verificarGrounding.js';
import { ResponderPerguntaUseCase } from '../../application/use-cases/ResponderPergunta.js';
import type { Citacao } from '../../domain/entities/Citacao.js';
import { config } from '../../infrastructure/config.js';
import { ClaudeChatProvider } from '../../infrastructure/claude/ClaudeChatProvider.js';
import { OllamaEmbeddingProvider } from '../../infrastructure/ollama/OllamaEmbeddingProvider.js';
import { JsonVectorStoreRepository } from '../../infrastructure/vectorstore/JsonVectorStoreRepository.js';

function lerPergunta(): string {
  return process.argv.slice(2).join(' ').trim();
}

function formatarCitacao(citacao: Citacao): string {
  const partes = [citacao.norma.toUpperCase(), `art. ${citacao.artigo}`];
  if (citacao.paragrafo) partes.push(`§ ${citacao.paragrafo}`);
  if (citacao.inciso) partes.push(`inciso ${citacao.inciso}`);
  if (citacao.alinea) partes.push(`alínea ${citacao.alinea}`);
  return partes.join(', ');
}

async function main(): Promise<void> {
  const pergunta = lerPergunta();
  if (pergunta.length === 0) {
    console.error('Uso: npm run perguntar -- "sua pergunta sobre a Reforma Tributária"');
    process.exitCode = 1;
    return;
  }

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

  const resultado = await responderPergunta.executar(pergunta, config.limites);

  if (resultado.erro) {
    console.error(`Erro na etapa "${resultado.erro.etapa}": ${resultado.erro.motivo}`);
    if (resultado.erro.causa instanceof Error) {
      console.error(`Causa: ${resultado.erro.causa.message}`);
    }
    process.exitCode = 1;
    return;
  }

  if (resultado.fallback) {
    console.log('Não foi possível responder com confiança suficiente:');
    console.log(resultado.fallback);
    console.log(`\n(${resultado.tentativas} tentativa(s) de recuperação)`);
    return;
  }

  console.log(resultado.resposta);
  console.log('\nCitações:');
  for (const citacao of resultado.citacoes) {
    console.log(`- ${formatarCitacao(citacao)}`);
  }
  console.log(`\nTentativas: ${resultado.tentativas} | Confiança: ${resultado.confianca.toFixed(2)}`);
}

main().catch((erro: unknown) => {
  console.error('Erro ao processar a pergunta:', erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
});
