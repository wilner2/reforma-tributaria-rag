# RAG — Reforma Tributária (IBS/CBS)

Projeto pessoal de estudo: um assistente que responde perguntas sobre a Reforma Tributária brasileira
(EC 132/2023 e LC 214/2025 — IBS, CBS e Imposto Seletivo), com respostas citando o artigo exato de
onde vieram. O objetivo explícito é praticar RAG de verdade (retrieval + generation, não só busca) e
LangGraph — um grafo de estados com ciclos condicionais, não uma chain linear.

Projeto irmão de [radar-licitacoes](../radar-licitacoes), mas deliberadamente mais enxuto em
infraestrutura — o foco aqui é o comportamento do agente, não banco de dados.

## Por que este desenho

- **Corpus jurídico, não genérico**: legislação tem estrutura hierárquica real (artigo → parágrafo →
  inciso → alínea), remissões entre artigos e vigências — um teste muito mais honesto de chunking e
  grounding do que um PDF qualquer. Resposta errada aqui tem consequência real, o que força disciplina
  de citação de fonte.
- **Chunking por artigo, não por tamanho de caractere**: `src/domain/services/chunking.ts` divide o
  texto respeitando os limites de `Art. N`, preservando parágrafos/incisos dentro do artigo a que
  pertencem. Cortar por tamanho fixo quebraria essa estrutura no meio de uma frase legal.
- **Armazenamento vetorial escrito à mão, sem lib de índice**: `src/domain/services/buscaVetorial.ts`
  faz busca por similaridade de cosseno em JS puro sobre um array em memória, persistido em JSON em
  disco por `src/infrastructure/vectorstore/JsonVectorStoreRepository.ts` — sem HNSW, sem banco vetorial
  dedicado. Para o volume de um corpus de reforma tributária (centenas de artigos, não milhões), busca
  força-bruta é rápida o suficiente e muito mais transparente para aprender: dá pra ver exatamente como
  a similaridade é calculada, sem caixa-preta de índice aproximado.
- **Clean Architecture + SOLID como regra do projeto**: `domain` (entidades e portas, sem I/O),
  `application` (casos de uso e grafo), `infrastructure` (Ollama, Claude, índice JSON, leitura de
  corpus) e `interfaces` (CLIs) — ver [ADR-0001](docs/adr/0001-clean-architecture-solid.md) e
  `CLAUDE.md`.
- **Embedding local, geração via Claude**: `nomic-embed-text` roda localmente no Ollama (não há API
  de embeddings da Anthropic, e nunca foi o gargalo de qualidade). Reformulação, avaliação de
  relevância, geração e verificação de grounding usam Claude (`ClaudeChatProvider`, padrão
  `claude-haiku-4-5`) — testado originalmente com `llama3.1` local, que se mostrou pouco confiável
  em tarefas de julgamento estruturado (o mesmo contexto correto era julgado "suficiente" numa
  tentativa e "insuficiente" noutra) — ver `docs/evidencias/T-018-e2e-ollama-real.md` para o
  histórico completo da investigação que motivou a troca.
- **Grafo com ciclo condicional de verdade (LangGraph `StateGraph`), não uma chain**: reformular
  pergunta → recuperar → avaliar relevância dos documentos → se insuficiente, reformular de novo e
  tentar de outra forma → gerar resposta com citação → checar se a resposta é fiel ao contexto
  recuperado, regenerando se não for. `src/application/graph/grafoCorretivo.ts` — os nós
  individuais (`src/application/graph/nos/`) são portas/adapters comuns, sem dependência do
  LangGraph; só a orquestração usa `StateGraph`/`Annotation`.

## Corpus

Os textos da EC 132/2023 e da LC 214/2025 não são baixados automaticamente (scraping do Planalto é
frágil e não é o objetivo de aprendizado deste projeto) — baixe manualmente o texto oficial e salve como
`.txt` em `corpus/` (ex.: `corpus/lc214.txt`, `corpus/ec132.txt`) antes de rodar a ingestão.

## Rodando localmente

Pré-requisitos: Ollama rodando (só para embeddings) — via [instalação nativa](https://ollama.com) ou
via Docker Compose (abaixo, mais simples de reproduzir) — e uma chave de API da Anthropic
(`ANTHROPIC_API_KEY`) para a geração/avaliação/reformulação/grounding via Claude.

### Opção A — Docker Compose (recomendado, para o Ollama)

```bash
cp .env.example .env   # preencher ANTHROPIC_API_KEY
npm install

docker compose up -d ollama          # sobe o Ollama em background, com volume persistente
docker compose exec ollama ollama pull nomic-embed-text

# colocar os textos em corpus/ antes deste passo — ver seção Corpus acima
npm run ingest
npm run perguntar -- "o que é o IBS?"
```

`docker compose ps` mostra o healthcheck do serviço; `docker compose down` para o container mantendo
o modelo baixado (volta a estar disponível no próximo `up`, graças ao volume `ollama_dados`). Para
descartar o modelo também, use `docker compose down -v`.

### Opção B — Ollama instalado localmente

```bash
cp .env.example .env   # preencher ANTHROPIC_API_KEY
npm install

ollama pull nomic-embed-text   # único modelo necessário — geração/avaliação usam Claude, não Ollama

# colocar os textos em corpus/ antes deste passo — ver seção Corpus acima
npm run ingest
npm run perguntar -- "o que é o IBS?"
```

### Comandos comuns (qualquer opção)

```bash
npm run typecheck
npm run test        # testes unitários e de integração local (sem depender de Ollama/Claude reais)
npm run test:e2e     # testes end-to-end contra Ollama e Claude reais (precisa de ANTHROPIC_API_KEY)
npm run avaliar      # conjunto de perguntas de referência com resposta esperada conhecida
```

### Diagnóstico

- `curl http://localhost:11434/api/tags` lista os modelos baixados no Ollama — se `nomic-embed-text`
  não aparecer, rode `ollama pull nomic-embed-text` antes de `npm run ingest`/`perguntar`.
- Erros de Ollama/Claude indisponível, índice ausente ou corpus inválido saem com mensagem clara e
  `exit 1` em todas as CLIs (nunca um stack trace cru) — ver `src/domain/errors/`.
- `CLAUDE_MODEL` (`.env.example`, padrão `claude-haiku-4-5`) troca o modelo de chat sem tocar em
  código — útil para subir para `claude-sonnet-5` se precisar de mais qualidade de julgamento.
- `RAG_K`, `RAG_LIMIAR_SIMILARIDADE`, `RAG_LIMITE_REFORMULACOES`, `RAG_LIMITE_REGENERACOES` (ver
  `.env.example`) ajustam a recuperação e o ciclo corretivo sem tocar em código.

## Status

Fases 0–3 concluídas (arquitetura, ingestão jurídica, grafo Corrective RAG completo em LangGraph,
CLIs `ingerir`/`perguntar`/`avaliar`), T-017 (testes unitários dos contratos críticos) e T-018
(testes end-to-end, geração migrada de Ollama/llama3.1 para Claude após a validação e2e revelar
instabilidade do modelo local). Faltam: observabilidade (T-019) e CI (T-021) — ver
[backlog](docs/tickets/backlog.md) para o estado detalhado.
