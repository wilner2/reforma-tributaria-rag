import { join } from 'node:path';
import { GrafoCorretivo } from "../../src/application/graph/grafoCorretivo.js";
import { AvaliarRelevanciaNode } from "../../src/application/graph/nos/avaliarRelevancia.js";
import { GerarNode } from "../../src/application/graph/nos/gerar.js";
import { RecuperarNode } from "../../src/application/graph/nos/recuperar.js";
import { ReformularNode } from "../../src/application/graph/nos/reformular.js";
import { VerificarGroundingNode } from "../../src/application/graph/nos/verificarGrounding.js";
import { ResponderPerguntaUseCase } from "../../src/application/use-cases/ResponderPergunta.js";
import { config } from "../../src/infrastructure/config.js";
import { ClaudeChatProvider } from "../../src/infrastructure/claude/ClaudeChatProvider.js";
import { OllamaEmbeddingProvider } from "../../src/infrastructure/ollama/OllamaEmbeddingProvider.js";
import { JsonVectorStoreRepository } from "../../src/infrastructure/vectorstore/JsonVectorStoreRepository.js";

/** Envolve `fetch` contando quantas chamadas de rede foram feitas — usado nos testes e2e para
 * registrar "número de chamadas" (T-018) sem tocar em código de produção. */
export function contadorDeChamadas(fetchBase: typeof fetch = fetch): { fetchImpl: typeof fetch; contagem: () => number } {
  let chamadas = 0;
  const fetchImpl: typeof fetch = async (...args) => {
    chamadas++;
    return fetchBase(...args);
  };
  return { fetchImpl, contagem: () => chamadas };
}

export interface ComposicaoReal {
  responderPergunta: ResponderPerguntaUseCase;
  contarChamadasEmbedding: () => number;
  contarChamadasChat: () => number;
}

/** Composição real (mesmos providers/nós que `src/interfaces/cli/perguntar.ts`), mas com fetch
 * instrumentado para contar chamadas — usada só nos testes e2e (T-018), nunca em produção. O
 * embedding continua no Ollama (`ollamaUrl`/`modeloEmbedding`); o chat vai para Claude
 * (`claudeModel`, chave via `ANTHROPIC_API_KEY` do ambiente). */
export function compor(opcoes: { ollamaUrl?: string; claudeModel?: string; modeloEmbedding?: string } = {}): ComposicaoReal {
  const embeddingCounter = contadorDeChamadas();
  const chatCounter = contadorDeChamadas();

  const embeddingProvider = new OllamaEmbeddingProvider(
    opcoes.ollamaUrl ?? config.ollamaUrl,
    opcoes.modeloEmbedding ?? config.ollamaEmbeddingModel,
    embeddingCounter.fetchImpl,
  );
  const chatProvider = new ClaudeChatProvider(opcoes.claudeModel ?? config.claudeModel, undefined, chatCounter.fetchImpl);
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

  return {
    responderPergunta,
    contarChamadasEmbedding: embeddingCounter.contagem,
    contarChamadasChat: chatCounter.contagem,
  };
}
