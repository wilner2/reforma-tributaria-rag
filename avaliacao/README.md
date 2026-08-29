# Avaliação (T-015 / T-016)

Conjunto de perguntas de referência com resposta esperada conhecida, usado para medir o
comportamento do sistema de ponta a ponta (`npm run avaliar`) sem intervenção manual — não é um
teste unitário com fakes, é uma execução real contra o índice vetorial e o modelo de chat
configurados em `.env`.

## `conjunto-referencia.json`

Cada item segue `ItemReferencia`
(`src/application/use-cases/AvaliarConjuntoReferencia.ts`):

```jsonc
{
  "id": "imposto-seletivo-fiscalizacao",
  "categoria": "administracao",
  "pergunta": "Qual órgão administra e fiscaliza o Imposto Seletivo?",
  "comSuporte": true,
  "citacoesEsperadas": [{ "norma": "lc214", "artigo": "411" }]
}
```

- `comSuporte: true` — a pergunta tem resposta no corpus atual; `citacoesEsperadas` lista os
  dispositivos (norma + artigo, opcionalmente `paragrafo`/`inciso`/`alinea`) que uma resposta
  correta deveria citar.
- `comSuporte: false` — pergunta deliberadamente sem evidência no corpus (fora de escopo, como
  ITBI, ou sem relação nenhuma com o domínio). `citacoesEsperadas` fica vazio. Serve para validar
  a regra de negócio mais importante do projeto: **o sistema não pode inventar resposta** — ver
  `respostaIndevidamenteAssertiva` em `MetricasAvaliacao`.
- `perguntaRelacionada` (opcional) — aponta o `id` de outro item sobre o mesmo tema, só para
  navegação humana ao ler o conjunto; não é consumido pelo código de avaliação.

Todo `citacoesEsperadas` é validado contra os chunks reais do corpus atual em
`tests/unit/avaliacao/conjunto-referencia.test.ts` (T-015 não pode ter no gabarito uma citação que
não existe) — rode `npm run test` depois de editar este arquivo.

## Rodando

```bash
npm run avaliar
```

Executa cada pergunta pelo grafo corretivo completo (mesmo caminho de `npm run perguntar`) e
grava métricas agregadas + o detalhe por item em `relatorios/ultimo-relatorio.json` (gitignorado —
é saída, não histórico). Consome chamadas reais de API (Claude) e Ollama; não é gratuito nem
instantâneo, mas é o jeito mais honesto de medir o sistema — as mesmas métricas de
`recuperacaoDaFonteCorreta`, `precisaoDeCitacao` e `taxaDeGroundingAprovado` que o
`README.md` do projeto cita.
