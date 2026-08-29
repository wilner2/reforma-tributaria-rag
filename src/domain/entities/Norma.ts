export type TipoNorma = 'emenda-constitucional' | 'lei-complementar';

export interface Norma {
  identificador: string;
  nome: string;
  tipo: TipoNorma;
  fonteOficial: string;
}

export const NORMAS: Record<string, Norma> = {
  ec132: {
    identificador: 'ec132',
    nome: 'Emenda Constitucional nº 132, de 20 de dezembro de 2023',
    tipo: 'emenda-constitucional',
    fonteOficial: 'Diário Oficial da União',
  },
  lc214: {
    identificador: 'lc214',
    nome: 'Lei Complementar nº 214, de 16 de janeiro de 2025',
    tipo: 'lei-complementar',
    fonteOficial: 'Diário Oficial da União',
  },
};
