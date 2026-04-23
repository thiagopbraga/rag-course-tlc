# Design técnico — RAG MVP (NestJS)

## Contexto

Migração do protótipo Express para **NestJS + TypeORM + PostgreSQL**, com **Qdrant** para vetores, **MinIO** para armazenamento de objetos, **Redis** para cache de respostas e fila **BullMQ** para ingestão assíncrona de documentos.

## Objetivos

- Ingestão multi-formato (PDF, DOCX, TXT, HTML, Markdown) com processamento assíncrono.
- Versionamento de documentos e metadados em PostgreSQL.
- Consulta RAG com filtros opcionais (`productType`, `versionId`), cache de respostas e auditoria (`query_logs`).
- Respostas com citações e rastreabilidade de fontes.

## Escopo do MVP

**Incluído:** API de documentos, fila de ingestão, worker de indexação, integração OpenAI (embeddings + chat), Qdrant, cache Redis, persistência relacional, Swagger em `/api`.

**Fora do escopo:** autenticação/RBAC, busca híbrida (BM25 + vetor), re-ranking, API Gateway dedicado.

## Arquitetura

```mermaid
flowchart LR
  Client[Cliente] --> API[NestJS]
  API --> PG[(PostgreSQL)]
  API --> MinIO[(MinIO)]
  API --> Redis[(Redis)]
  API --> Qdrant[(Qdrant)]
  Redis --> Worker[Worker BullMQ]
  Worker --> MinIO
  Worker --> Qdrant
  Worker --> PG
  API --> OpenAI[OpenAI]
```

### Fluxos principais

1. **Upload (`POST /documents`, `202 Accepted`)** — grava arquivo no MinIO, cria `documents` / `document_versions`, enfileira job `ingest` com `jobId = versionId`.
2. **Ingestão** — worker baixa o arquivo, extrai texto, faz chunking (1000 / overlap 200), gera embeddings, faz upsert no Qdrant com payload rico; remove vetores da versão anterior indexada quando uma nova versão conclui com sucesso; persiste `document_chunks`.
3. **Consulta (`POST /query`)** — chave de cache (hash de pergunta + filtros); embedding da pergunta; busca no Qdrant com filtro opcional; LLM com prompt restritivo; grava `query_logs`; `POST /query/stream` para SSE.

## Modelo de dados (PostgreSQL)

- **documents** — metadados do produto/documento; `current_version_id` aponta para a versão atualmente indexada após sucesso.
- **document_versions** — arquivo no MinIO (`file_key`), status de processamento (`PENDING` / `PROCESSED` / `FAILED`).
- **document_chunks** — índice dos chunks e `qdrant_point_id`.
- **query_logs** — auditoria: pergunta, resposta, fontes (JSON), `cache_hit`, latência, modelo.

## Decisões

| Decisão | Escolha | Motivo |
|--------|---------|--------|
| Framework | NestJS | Alinhado às convenções do repositório e modularidade |
| Vetores | Qdrant (mantido) | Já adotado; filtros por payload para produto/versão |
| Metadados | PostgreSQL | Versionamento, auditoria e integridade relacional |
| Fila | BullMQ + Redis DB separado do cache | Isolamento de carga de fila vs cache |
| Storage | MinIO | Compatível com S3, fácil de rodar localmente |

## Riscos e mitigações

| Risco | Mitigação |
|-------|-----------|
| Alucinação do LLM | Prompt restritivo; respostas apenas com contexto recuperado |
| Custo/latência OpenAI | Cache Redis em consultas repetidas |
| Falha na ingestão | Status `FAILED` e `error_message` na versão |

## Estratégia de testes

- **Unitário:** extractors, chunker, `QueryService` com mocks, smoke do `IngestionProcessor`.
- **E2E:** containers PostgreSQL + Redis (Testcontainers), mocks de Qdrant/MinIO/fila/worker onde necessário; smoke de `GET /` e `POST /documents`.

## Operação

- Subir dependências: `docker compose up -d`
- Aplicar migrações: `npm run migration:run`
- Variáveis: ver `.env.example`

## Próximos passos sugeridos

- Autenticação e autorização por tipo de documento.
- Busca híbrida (BM25 + denso) e re-ranking.
- Métricas e tracing (OpenTelemetry).
