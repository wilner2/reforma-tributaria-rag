export interface ArtigoChunk {
  identificador: string;
  numeroArtigo: string;
  texto: string;
}

const PADRAO_ARTIGO = /\nArt\.\s*(\d+[º°]?[-A-Z]*)\.?\s*/g;

export function dividirEmArtigos(fonte: string, textoCompleto: string): ArtigoChunk[] {
  const texto = `\n${textoCompleto}`;
  const posicoes: { numero: string; inicio: number }[] = [];

  for (const match of texto.matchAll(PADRAO_ARTIGO)) {
    posicoes.push({ numero: match[1]!, inicio: match.index! });
  }

  const chunks: ArtigoChunk[] = [];
  for (let i = 0; i < posicoes.length; i++) {
    const atual = posicoes[i]!;
    const proximo = posicoes[i + 1];
    const fim = proximo ? proximo.inicio : texto.length;
    const corpo = texto.slice(atual.inicio, fim).trim();

    if (corpo.length === 0) continue;

    chunks.push({
      identificador: `${fonte}-art-${atual.numero}`,
      numeroArtigo: atual.numero,
      texto: corpo,
    });
  }

  return chunks;
}
