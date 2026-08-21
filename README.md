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
- **Chunking por artigo, não por tamanho de caractere**: `src/ingestao/chunking.ts` divide o texto
  respeitando os limites de `Art. N`, preservando parágrafos/incisos dentro do artigo a que pertencem.
  Cortar por tamanho fixo quebraria essa estrutura no meio de uma frase legal.
- **Armazenamento vetorial escrito à mão, sem lib de índice**: `src/vectorstore/armazenamento.ts` faz
  busca por similaridade de cosseno em JS puro sobre um array em memória/JSON em disco — sem HNSW, sem
  banco vetorial dedicado. Para o volume de um corpus de reforma tributária (centenas de artigos, não
  milhões), busca força-bruta é rápida o suficiente e muito mais transparente para aprender: dá pra ver
  exatamente como a similaridade é calculada, sem caixa-preta de índice aproximado.
- **LLM 100% local (Ollama)**: mesma filosofia do radar-licitacoes — sem depender de API paga.
  Trade-off consciente: modelos locais são mais fracos em tarefas de julgamento (avaliar relevância de
  documento recuperado, checar se uma resposta é fiel ao contexto), o que pode gerar mais ruído/loop no
  grafo — mas lidar com isso também é aprendizado real (LLM fraco em produção é o caso comum, não o raro).
- **Grafo com ciclo condicional (Corrective RAG), não uma chain**: reformular pergunta → recuperar →
  avaliar relevância dos documentos → se insuficiente, reformular de novo e tentar de outra forma → gerar
  resposta com citação → checar se a resposta é fiel ao contexto recuperado. O ciclo entre "avaliar" e
  "reformular" é o motivo real de usar LangGraph em vez de uma chain do LangChain puro.

## Corpus

Os textos da EC 132/2023 e da LC 214/2025 não são baixados automaticamente (scraping do Planalto é
frágil e não é o objetivo de aprendizado deste projeto) — baixe manualmente o texto oficial e salve como
`.txt` em `corpus/` (ex.: `corpus/lc214.txt`, `corpus/ec132.txt`) antes de rodar a ingestão.

## Rodando localmente

Pré-requisito: [Ollama](https://ollama.com) rodando localmente.

```bash
cp .env.example .env
npm install

ollama pull nomic-embed-text   # embeddings
ollama pull llama3.1           # geração/avaliação nos nós do grafo

# colocar os textos em corpus/ antes deste passo — ver seção Corpus acima
npm run ingest      # chunking por artigo + embedding + índice vetorial local

npm run perguntar -- "o que é o IBS?"

npm run typecheck
npm run test        # testes unitários das partes sem I/O (chunking, similaridade)
npm run avaliar      # conjunto de perguntas de referência com resposta esperada conhecida
```

## Status

Em construção. Já implementado e validado: chunking por artigo, armazenamento/busca vetorial (JS puro,
sem dependência nativa). Faltam: pipeline de ingestão real (ler `corpus/`, gerar embeddings, salvar
índice), e o grafo LangGraph em si (reformular, recuperar, avaliar relevância, gerar, checar grounding).
