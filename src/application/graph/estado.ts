import type { Citacao } from '../../domain/entities/Citacao.js';
import type { ResultadoBusca } from '../../domain/entities/DocumentoIndexado.js';

/**
 * Limites de ciclo do grafo — obrigatórios (sem default escondido): quem cria o estado inicial
 * decide explicitamente até onde o Corrective RAG pode reformular/regenerar antes de cair em
 * fallback (RN-08, RF-08, RF-13).
 */
export interface LimitesGrafo {
  /** Número máximo de reformulações após a tentativa original (não conta a primeira busca). */
  limiteReformulacoes: number;
  /** Número máximo de regenerações de resposta após grounding reprovado. */
  limiteRegeneracoes: number;
}

export interface AvaliacaoRelevancia {
  suficiente: boolean;
  motivo: string;
}

/** Uma tentativa de recuperação: a pergunta usada (original ou reformulada), o resultado da busca
 * e a avaliação de relevância feita sobre ela — cada ciclo do grafo adiciona uma nova tentativa. */
export interface TentativaRecuperacao {
  pergunta: string;
  resultados: ResultadoBusca[];
  avaliacao?: AvaliacaoRelevancia;
}

/** Etapa do grafo em que um erro ocorreu — permite diagnosticar sem inspecionar stack trace. */
export type EtapaGrafo = 'reformulacao' | 'recuperacao' | 'avaliacao' | 'geracao' | 'grounding';

export interface ErroGrafo {
  etapa: EtapaGrafo;
  motivo: string;
  causa?: unknown;
}

export interface FallbackGrafo {
  motivo: string;
}

export interface EstadoGrafo {
  perguntaOriginal: string;
  limites: LimitesGrafo;
  tentativas: TentativaRecuperacao[];
  resposta?: string;
  citacoes: Citacao[];
  regeneracoes: number;
  groundingAprovado?: boolean;
  confianca?: number;
  fallback?: FallbackGrafo;
  erro?: ErroGrafo;
}

export function criarEstadoInicial(perguntaOriginal: string, limites: LimitesGrafo): EstadoGrafo {
  if (limites.limiteReformulacoes < 0 || !Number.isInteger(limites.limiteReformulacoes)) {
    throw new Error(`limiteReformulacoes deve ser um inteiro >= 0, recebido: ${limites.limiteReformulacoes}`);
  }
  if (limites.limiteRegeneracoes < 0 || !Number.isInteger(limites.limiteRegeneracoes)) {
    throw new Error(`limiteRegeneracoes deve ser um inteiro >= 0, recebido: ${limites.limiteRegeneracoes}`);
  }

  return {
    perguntaOriginal,
    limites,
    tentativas: [],
    citacoes: [],
    regeneracoes: 0,
  };
}

/** `tentativas.length` inclui a busca original — reformulações são as tentativas além dela. */
export function limiteDeReformulacoesAtingido(estado: EstadoGrafo): boolean {
  return estado.tentativas.length > estado.limites.limiteReformulacoes;
}

export function limiteDeRegeneracoesAtingido(estado: EstadoGrafo): boolean {
  return estado.regeneracoes > estado.limites.limiteRegeneracoes;
}

export function ultimaTentativa(estado: EstadoGrafo): TentativaRecuperacao | undefined {
  return estado.tentativas[estado.tentativas.length - 1];
}
