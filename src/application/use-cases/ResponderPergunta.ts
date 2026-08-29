import type { Citacao } from '../../domain/entities/Citacao.js';
import type { ResultadoBusca } from '../../domain/entities/DocumentoIndexado.js';
import { ultimaTentativa, type ErroGrafo, type EstadoGrafo, type LimitesGrafo } from '../graph/estado.js';
import type { GrafoCorretivoExecutavel } from '../graph/grafoCorretivo.js';

export interface RespostaFinal {
  resposta?: string;
  citacoes: Citacao[];
  tentativas: number;
  regeneracoes: number;
  confianca: number;
  fallback?: string;
  erro?: ErroGrafo;
  /** Documentos recuperados na última tentativa — expostos para auditoria (T-014) e para a
   * métrica de "recuperação da fonte correta" (T-016), que é distinta de "citação correta": a
   * fonte certa pode ter sido recuperada mesmo quando a geração não chegou a citá-la. */
  documentosRecuperados: ResultadoBusca[];
  groundingAprovado?: boolean;
}

/**
 * Confiança: começa do melhor score de similaridade da última tentativa (sinal real de quão perto
 * a busca chegou) e é penalizada por cada reformulação e regeneração que precisou (sinal de que o
 * sistema teve dificuldade) — heurística simples e determinística, não uma probabilidade
 * calibrada. Serve para o usuário/avaliação (T-016) distinguirem respostas "de primeira" de
 * respostas que só saíram depois de várias tentativas.
 */
function calcularConfianca(estado: EstadoGrafo): number {
  if (estado.erro || estado.fallback) {
    return 0;
  }

  const tentativa = ultimaTentativa(estado);
  const melhorScore =
    tentativa && tentativa.resultados.length > 0 ? Math.max(...tentativa.resultados.map((resultado) => resultado.score)) : 0;

  const penalidadeReformulacoes = (estado.tentativas.length - 1) * 0.1;
  const penalidadeRegeneracoes = estado.regeneracoes * 0.1;

  return Math.max(0, Math.min(1, melhorScore - penalidadeReformulacoes - penalidadeRegeneracoes));
}

function construirResultado(estado: EstadoGrafo): RespostaFinal {
  return {
    resposta: estado.resposta,
    citacoes: estado.citacoes,
    tentativas: estado.tentativas.length,
    regeneracoes: estado.regeneracoes,
    confianca: calcularConfianca(estado),
    fallback: estado.fallback?.motivo,
    erro: estado.erro,
    documentosRecuperados: ultimaTentativa(estado)?.resultados ?? [],
    groundingAprovado: estado.groundingAprovado,
  };
}

/**
 * Função reutilizável (pelas CLIs `perguntar` e `avaliar`) que executa o grafo completo
 * (`GrafoCorretivo`, T-008 a T-013 reescritos em cima de `StateGraph` do LangGraph): reformulação,
 * recuperação, avaliação de relevância, geração e verificação de grounding, com os ciclos
 * condicionais entre eles.
 */
export class ResponderPerguntaUseCase {
  public constructor(private readonly grafo: GrafoCorretivoExecutavel) {}

  public async executar(pergunta: string, limites: LimitesGrafo): Promise<RespostaFinal> {
    const estadoFinal = await this.grafo.executar(pergunta, limites);
    return construirResultado(estadoFinal);
  }
}
