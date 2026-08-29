import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { Citacao } from '../../domain/entities/Citacao.js';
import type { ResultadoBusca } from '../../domain/entities/DocumentoIndexado.js';
import type { NoAvaliacaoRelevancia } from './nos/avaliarRelevancia.js';
import type { ResultadoGeracao, NoGeracao } from './nos/gerar.js';
import type { NoRecuperacao, StatusRecuperacao } from './nos/recuperar.js';
import type { NoReformulacao } from './nos/reformular.js';
import type { NoVerificacaoGrounding } from './nos/verificarGrounding.js';
import {
  criarEstadoInicial,
  limiteDeReformulacoesAtingido,
  type AvaliacaoRelevancia,
  type ErroGrafo,
  type EstadoGrafo,
  type FallbackGrafo,
  type LimitesGrafo,
  type TentativaRecuperacao,
} from './estado.js';

const MOTIVO_RECUPERACAO_VAZIA = 'recuperação vazia — nenhum documento retornado pelo índice para esta formulação';

function listarDispositivos(resultados: readonly ResultadoBusca[]): string {
  return resultados.map((resultado) => `${resultado.documento.norma} art. ${resultado.documento.numeroArtigo}`).join(', ');
}

function fallbackGroundingReprovado(resultados: readonly ResultadoBusca[]): string {
  return (
    `Não foi possível confirmar que a resposta gerada é totalmente fiel aos trechos legais ` +
    `recuperados, mesmo após regenerar. Para não arriscar informação incorreta, nenhuma resposta ` +
    `é apresentada — consulte diretamente os dispositivos recuperados: ${listarDispositivos(resultados)}.`
  );
}

/**
 * Validação e2e (T-018) mostrou que o julgamento de "suficiente" do próprio nó de geração pode
 * ser ruidoso dependendo do modelo — a mesma pergunta e o mesmo contexto às vezes geram uma
 * resposta completa e correta, às vezes `{"suficiente": false, "resposta": ""}`. Por isso não
 * confiamos cegamente na frase do modelo como fallback final: a frase-base é sempre construída em
 * código, o texto do modelo (se houver) só entra como complemento entre parênteses.
 */
function fallbackGeracaoInsuficiente(resultados: readonly ResultadoBusca[], motivoModelo: string): string {
  const complemento = motivoModelo.trim().length > 0 ? ` (${motivoModelo.trim()})` : '';
  return (
    `Não há evidência suficiente nos trechos recuperados para responder com confiança${complemento}. ` +
    `Consulte diretamente os dispositivos recuperados: ${listarDispositivos(resultados)}.`
  );
}

/**
 * Estado do `StateGraph` — superconjunto de `EstadoGrafo` (T-008): além dos campos públicos que
 * `ResponderPerguntaUseCase` consome, carrega campos de trabalho transitórios entre nós
 * (`perguntaAtual`, `resultadosAtuais`, `statusRecuperacaoAtual`, `geracaoAtual`,
 * `trechosNaoSuportados`) que não existiam na versão escrita à mão porque lá viviam em variáveis
 * locais do laço `for`. Aqui precisam ser campos de estado porque cada nó do LangGraph é uma
 * função pura de estado — não há closure compartilhada entre chamadas de nós.
 */
const EstadoAnotado = Annotation.Root({
  perguntaOriginal: Annotation<string>,
  limites: Annotation<LimitesGrafo>,
  perguntaAtual: Annotation<string>({ reducer: (_atual, novo) => novo, default: () => '' }),
  tentativas: Annotation<TentativaRecuperacao[]>({
    reducer: (atuais, novas) => [...atuais, ...novas],
    default: () => [],
  }),
  resultadosAtuais: Annotation<ResultadoBusca[]>({ reducer: (_atual, novo) => novo, default: () => [] }),
  statusRecuperacaoAtual: Annotation<StatusRecuperacao | undefined>({
    reducer: (_atual, novo) => novo,
    default: () => undefined,
  }),
  geracaoAtual: Annotation<ResultadoGeracao | undefined>({ reducer: (_atual, novo) => novo, default: () => undefined }),
  trechosNaoSuportados: Annotation<readonly string[]>({ reducer: (_atual, novo) => novo, default: () => [] }),
  resposta: Annotation<string | undefined>({ reducer: (_atual, novo) => novo, default: () => undefined }),
  citacoes: Annotation<Citacao[]>({ reducer: (_atual, novo) => novo, default: () => [] }),
  regeneracoes: Annotation<number>({ reducer: (_atual, novo) => novo, default: () => 0 }),
  groundingAprovado: Annotation<boolean | undefined>({ reducer: (_atual, novo) => novo, default: () => undefined }),
  fallback: Annotation<FallbackGrafo | undefined>({ reducer: (_atual, novo) => novo, default: () => undefined }),
  erro: Annotation<ErroGrafo | undefined>({ reducer: (_atual, novo) => novo, default: () => undefined }),
});

type Estado = typeof EstadoAnotado.State;
type AtualizacaoEstado = typeof EstadoAnotado.Update;

export interface NosDoGrafoCorretivo {
  reformular: NoReformulacao;
  recuperar: NoRecuperacao;
  avaliarRelevancia: NoAvaliacaoRelevancia;
  gerar: NoGeracao;
  verificarGrounding: NoVerificacaoGrounding;
}

function construirNos(nos: NosDoGrafoCorretivo) {
  async function reformularNode(estado: Estado): Promise<AtualizacaoEstado> {
    if (estado.tentativas.length === 0) {
      return { perguntaAtual: estado.perguntaOriginal };
    }
    try {
      const perguntaAtual = await nos.reformular.executar(
        estado.perguntaOriginal,
        estado.tentativas.map((tentativa) => tentativa.pergunta),
      );
      return { perguntaAtual };
    } catch (causa) {
      return { erro: { etapa: 'reformulacao', motivo: 'falha ao reformular a pergunta', causa } };
    }
  }

  async function recuperarNode(estado: Estado): Promise<AtualizacaoEstado> {
    try {
      const { resultados, status } = await nos.recuperar.executar(estado.perguntaAtual);
      return { resultadosAtuais: resultados, statusRecuperacaoAtual: status };
    } catch (causa) {
      return { erro: { etapa: 'recuperacao', motivo: 'falha ao recuperar documentos', causa } };
    }
  }

  async function avaliarNode(estado: Estado): Promise<AtualizacaoEstado> {
    let avaliacao: AvaliacaoRelevancia;
    if (estado.statusRecuperacaoAtual === 'vazia') {
      avaliacao = { suficiente: false, motivo: MOTIVO_RECUPERACAO_VAZIA };
    } else {
      try {
        avaliacao = await nos.avaliarRelevancia.executar(estado.perguntaAtual, estado.resultadosAtuais);
      } catch (causa) {
        return { erro: { etapa: 'avaliacao', motivo: 'falha ao avaliar relevância dos documentos recuperados', causa } };
      }
    }

    const novaTentativa: TentativaRecuperacao = {
      pergunta: estado.perguntaAtual,
      resultados: estado.resultadosAtuais,
      avaliacao,
    };
    const totalDeTentativas = estado.tentativas.length + 1;

    if (!avaliacao.suficiente && totalDeTentativas > estado.limites.limiteReformulacoes) {
      return {
        tentativas: [novaTentativa],
        fallback: {
          motivo:
            `limite de ${estado.limites.limiteReformulacoes} reformulação(ões) esgotado sem contexto suficiente — ` +
            `última avaliação: "${avaliacao.motivo}"`,
        },
      };
    }

    return { tentativas: [novaTentativa] };
  }

  async function gerarNode(estado: Estado): Promise<AtualizacaoEstado> {
    const tentativa = estado.tentativas[estado.tentativas.length - 1]!;
    let geracao: ResultadoGeracao;
    try {
      geracao = await nos.gerar.executar(tentativa.pergunta, tentativa.resultados, estado.trechosNaoSuportados);
    } catch (causa) {
      return { erro: { etapa: 'geracao', motivo: 'falha ao gerar resposta', causa } };
    }

    if (!geracao.suficiente) {
      const regeneracoes = estado.regeneracoes + 1;
      if (regeneracoes > estado.limites.limiteRegeneracoes) {
        return { regeneracoes, fallback: { motivo: fallbackGeracaoInsuficiente(tentativa.resultados, geracao.resposta) } };
      }
      return { regeneracoes, geracaoAtual: undefined };
    }

    return { geracaoAtual: geracao };
  }

  async function groundingNode(estado: Estado): Promise<AtualizacaoEstado> {
    const tentativa = estado.tentativas[estado.tentativas.length - 1]!;
    const geracao = estado.geracaoAtual!;

    let grounding;
    try {
      grounding = await nos.verificarGrounding.executar(geracao.resposta, tentativa.resultados);
    } catch (causa) {
      return { erro: { etapa: 'grounding', motivo: 'falha ao verificar grounding da resposta', causa } };
    }

    if (grounding.suportado) {
      return { resposta: geracao.resposta, citacoes: geracao.citacoes, groundingAprovado: true };
    }

    const regeneracoes = estado.regeneracoes + 1;
    if (regeneracoes > estado.limites.limiteRegeneracoes) {
      return {
        regeneracoes,
        groundingAprovado: false,
        fallback: { motivo: fallbackGroundingReprovado(tentativa.resultados) },
      };
    }

    return { regeneracoes, trechosNaoSuportados: grounding.trechosNaoSuportados, geracaoAtual: undefined };
  }

  return { reformularNode, recuperarNode, avaliarNode, gerarNode, groundingNode };
}

function terminou(estado: Estado): boolean {
  return estado.erro !== undefined || estado.fallback !== undefined;
}

export interface GrafoCorretivoExecutavel {
  executar(perguntaOriginal: string, limites: LimitesGrafo): Promise<EstadoGrafo>;
}

/**
 * Monta e compila o `StateGraph` do Corrective RAG: reformular → recuperar → avaliar (volta pra
 * reformular se insuficiente, dentro do limite) → gerar (regenera se insuficiente) → grounding
 * (regenera se reprovado, voltando pra gerar) → fim. Mesma lógica que
 * `CicloCorretivoRecuperacao` + `GeracaoComGrounding` implementavam à mão — ver ADR/README sobre
 * por que migrar para LangGraph de verdade.
 */
export class GrafoCorretivo implements GrafoCorretivoExecutavel {
  private readonly grafoCompilado;

  public constructor(nos: NosDoGrafoCorretivo) {
    const { reformularNode, recuperarNode, avaliarNode, gerarNode, groundingNode } = construirNos(nos);

    const builder = new StateGraph(EstadoAnotado)
      .addNode('reformular', reformularNode)
      .addNode('recuperar', recuperarNode)
      .addNode('avaliar', avaliarNode)
      .addNode('gerar', gerarNode)
      .addNode('grounding', groundingNode)
      .addEdge(START, 'reformular')
      .addConditionalEdges('reformular', (estado) => (terminou(estado) ? END : 'recuperar'))
      .addConditionalEdges('recuperar', (estado) => (terminou(estado) ? END : 'avaliar'))
      .addConditionalEdges('avaliar', (estado) => {
        if (terminou(estado)) return END;
        const ultima = estado.tentativas[estado.tentativas.length - 1];
        return ultima?.avaliacao?.suficiente ? 'gerar' : 'reformular';
      })
      .addConditionalEdges('gerar', (estado) => {
        if (terminou(estado)) return END;
        return estado.geracaoAtual ? 'grounding' : 'gerar';
      })
      .addConditionalEdges('grounding', (estado) => (terminou(estado) || estado.resposta !== undefined ? END : 'gerar'));

    this.grafoCompilado = builder.compile();
  }

  public async executar(perguntaOriginal: string, limites: LimitesGrafo): Promise<EstadoGrafo> {
    const estadoInicial = criarEstadoInicial(perguntaOriginal, limites);
    return this.grafoCompilado.invoke(estadoInicial);
  }
}
