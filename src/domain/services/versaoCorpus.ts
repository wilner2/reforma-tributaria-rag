import { createHash } from 'node:crypto';
import type { ArquivoCorpusBruto } from '../ports/LeitorCorpus.js';

/**
 * Identificador determinístico da versão do corpus a partir do conteúdo de todos os arquivos
 * lidos (independente da ordem em que foram listados) — usado para carimbar cada
 * `DocumentoIndexado` gerado numa mesma ingestão (T-006) e permitir detectar, em ingestões
 * futuras, se o corpus mudou desde a última vez.
 */
export function calcularVersaoCorpus(arquivos: readonly ArquivoCorpusBruto[]): string {
  const hash = createHash('sha256');
  const separador = '\0';

  for (const arquivo of [...arquivos].sort((a, b) => a.nomeArquivo.localeCompare(b.nomeArquivo))) {
    hash.update(arquivo.nomeArquivo);
    hash.update(separador);
    hash.update(arquivo.conteudo);
    hash.update(separador);
  }

  return hash.digest('hex');
}
