const PADRAO_REPETICAO_LONGA = /([^\p{L}\p{N}\s])\1{3,}/gu;

/**
 * Textos de emenda/alteração legal costumam usar sequências longas de pontos (ou outro caractere
 * repetido) como marcador de "texto inalterado, omitido aqui" — sem valor semântico, mas que
 * tokenizam de forma extremamente ineficiente (ex.: um chunk de 3.363 caracteres com 1.546 deles
 * sendo pontos repetidos estourou o limite de contexto do Ollama mesmo abaixo do limite de
 * caracteres do chunking). Colapsar essas sequências para o input do embedding evita isso sem
 * alterar o texto armazenado/citado (`DocumentoIndexado.texto` continua com o original intacto —
 * RN-02 exige reproduzir a citação sem alteração, e isso só afeta o vetor de busca).
 */
export function normalizarParaEmbedding(texto: string): string {
  return texto.replace(PADRAO_REPETICAO_LONGA, '$1$1$1');
}
