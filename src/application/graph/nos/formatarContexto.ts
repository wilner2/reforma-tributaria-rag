import type { ResultadoBusca } from '../../../domain/entities/DocumentoIndexado.js';

/** Formata os documentos recuperados como blocos numerados (norma + artigo + texto) para prompts
 * de avaliação/geração — mesma representação em ambos os nós, para o modelo ver o contexto de
 * forma consistente. */
export function formatarContexto(resultados: readonly ResultadoBusca[]): string {
  return resultados
    .map(
      (resultado, indice) =>
        `[${indice + 1}] ${resultado.documento.norma}, art. ${resultado.documento.numeroArtigo}:\n${resultado.documento.texto}`,
    )
    .join('\n\n');
}
