import type { ArtigoChunk } from '../entities/ArtigoChunk.js';

const PADRAO_ARTIGO = /\nArt\.\s*(\d+[º°]?(?:-[A-Z])?)\.?\s*/g;
const PADRAO_ANEXO = /\nANEXO(?:[ \t]+([A-ZÀ-Ú0-9]+))?[^\n]*/g;
const PADRAO_DISPOSITIVO_INTERNO =
  /\n(?:§\s*\d+[º°]?(?:-[A-Z])?\.?|§\s*único\.?|Parágrafo único\.?|[IVXLCDM]+\s*-\s|[a-z]\)\s)/g;

/**
 * Tamanho máximo (em caracteres) de um chunk antes de ser subdividido. Valor conservador: em
 * validação com o corpus real (T-007), o Ollama (nomic-embed-text) rejeitou chunks de ~25.000
 * caracteres com "input length exceeds the context length" — a maioria dos artigos fica bem
 * abaixo disso, então esse limite só entra em ação para os poucos artigos/anexos excepcionalmente
 * longos (ex.: artigo constitucional que substitui um bloco inteiro de texto entre aspas).
 */
const LIMITE_CARACTERES_CHUNK = 4000;

interface Marcador {
  numeroArtigo: string;
  inicio: number;
}

function coletarMarcadores(texto: string): Marcador[] {
  const marcadores: Marcador[] = [];

  for (const match of texto.matchAll(PADRAO_ARTIGO)) {
    marcadores.push({ numeroArtigo: match[1]!, inicio: match.index! });
  }

  for (const match of texto.matchAll(PADRAO_ANEXO)) {
    marcadores.push({ numeroArtigo: match[1] ? `anexo-${match[1]}` : 'anexo', inicio: match.index! });
  }

  return marcadores.sort((a, b) => a.inicio - b.inicio);
}

function criarChunk(norma: string, numeroArtigo: string, texto: string, sufixo?: number): ArtigoChunk {
  const identificador = `${norma}-art-${numeroArtigo}` + (sufixo === undefined ? '' : `-parte-${sufixo}`);
  return { identificador, norma, numeroArtigo, texto };
}

/** Divide o texto de um chunk grande demais nas fronteiras de §/inciso/alínea que ele contém. */
function dividirPorDispositivoInterno(texto: string): string[] {
  const posicoes = [...texto.matchAll(PADRAO_DISPOSITIVO_INTERNO)].map((match) => match.index!);
  if (posicoes.length === 0) {
    return [texto];
  }

  const segmentos: string[] = [];
  let inicioAnterior = 0;
  for (const posicao of posicoes) {
    const trecho = texto.slice(inicioAnterior, posicao).trim();
    if (trecho.length > 0) segmentos.push(trecho);
    inicioAnterior = posicao;
  }
  const ultimo = texto.slice(inicioAnterior).trim();
  if (ultimo.length > 0) segmentos.push(ultimo);

  return segmentos;
}

/** Último recurso: garante que nenhum pedaço ultrapasse o limite, mesmo sem marcador legal. */
function dividirPorTamanho(texto: string, limite: number): string[] {
  if (texto.length <= limite) {
    return [texto];
  }

  const partes: string[] = [];
  let atual = '';

  for (const linha of texto.split('\n')) {
    const candidato = atual.length === 0 ? linha : `${atual}\n${linha}`;
    if (candidato.length > limite && atual.length > 0) {
      partes.push(atual);
      atual = linha;
    } else {
      atual = candidato;
    }

    while (atual.length > limite) {
      partes.push(atual.slice(0, limite));
      atual = atual.slice(limite);
    }
  }

  if (atual.length > 0) partes.push(atual);

  return partes;
}

/**
 * Textos legais "compilados" (como os publicados pelo Planalto) por vezes trazem, para o mesmo
 * artigo, a redação original seguida da redação dada por uma lei posterior (cada dispositivo
 * alterado marcado com "(Redação dada por ...)" / "(Incluído por ...)") — as duas versões
 * completas aparecem em sequência no arquivo. Como a redação mais recente sempre vem depois da
 * anterior nesse formato, ao encontrar mais de um chunk com o mesmo `numeroArtigo` mantemos só a
 * última ocorrência — a versão desatualizada nunca chega a ser indexada/citável (RN-04: nunca
 * apresentar informação potencialmente superada como se fosse a vigente).
 */
function manterApenasRedacaoMaisRecente(chunks: ArtigoChunk[]): ArtigoChunk[] {
  const indiceFinalPorArtigo = new Map<string, number>();
  chunks.forEach((chunk, indice) => indiceFinalPorArtigo.set(chunk.numeroArtigo, indice));

  return chunks.filter((chunk, indice) => indiceFinalPorArtigo.get(chunk.numeroArtigo) === indice);
}

function dividirChunkGrande(chunk: ArtigoChunk): ArtigoChunk[] {
  if (chunk.texto.length <= LIMITE_CARACTERES_CHUNK) {
    return [chunk];
  }

  const partes = dividirPorDispositivoInterno(chunk.texto).flatMap((parte) =>
    dividirPorTamanho(parte, LIMITE_CARACTERES_CHUNK),
  );

  return partes.map((texto, indice) => criarChunk(chunk.norma, chunk.numeroArtigo, texto, indice + 1));
}

/**
 * Divide o texto de uma norma em chunks por artigo — na maioria dos casos, um chunk por artigo
 * inteiro, nunca cruzando a fronteira de dois artigos — preservando parágrafo/inciso/alínea
 * intactos dentro do texto do artigo a que pertencem. Além de artigos (`numeroArtigo` = "1º",
 * "156-A", etc.), também reconhece o preâmbulo (texto antes do primeiro "Art.", ex.: ementa da
 * norma) e anexos (seções "ANEXO ..." após os artigos) como chunks próprios — identificados por
 * `numeroArtigo` "preambulo" e "anexo"/"anexo-I" — em vez de descartar esse conteúdo ou anexá-lo
 * por engano ao artigo vizinho.
 *
 * Artigos/anexos excepcionalmente longos (acima de `LIMITE_CARACTERES_CHUNK`, ex.: um artigo
 * constitucional que substitui um bloco inteiro de texto) são subdivididos em várias partes
 * (`identificador` ganha sufixo `-parte-N`) para caber no limite de contexto do provedor de
 * embedding — mas todas as partes continuam associadas ao mesmo `numeroArtigo`, então nenhum
 * chunk pertence a mais de um artigo.
 *
 * Quando o mesmo artigo aparece mais de uma vez (redação original + redação dada por lei
 * posterior, no formato de texto compilado do Planalto), só a última ocorrência é mantida — ver
 * `manterApenasRedacaoMaisRecente`.
 */
export function dividirEmArtigos(norma: string, textoCompleto: string): ArtigoChunk[] {
  const texto = `\n${textoCompleto}`;
  const marcadores = coletarMarcadores(texto);

  if (marcadores.length === 0) {
    return [];
  }

  const chunks: ArtigoChunk[] = [];

  const preambulo = texto.slice(0, marcadores[0]!.inicio).trim();
  if (preambulo.length > 0) {
    chunks.push(criarChunk(norma, 'preambulo', preambulo));
  }

  for (let i = 0; i < marcadores.length; i++) {
    const atual = marcadores[i]!;
    const proximo = marcadores[i + 1];
    const fim = proximo ? proximo.inicio : texto.length;
    const corpo = texto.slice(atual.inicio, fim).trim();

    if (corpo.length === 0) continue;

    chunks.push(criarChunk(norma, atual.numeroArtigo, corpo));
  }

  return manterApenasRedacaoMaisRecente(chunks).flatMap(dividirChunkGrande);
}
