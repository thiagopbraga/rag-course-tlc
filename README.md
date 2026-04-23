# RAG — API (NestJS)

Sistema **RAG** (Retrieval-Augmented Generation) para documentos de produtos financeiros.
Oferece upload assíncrono, indexação vetorial em **Qdrant**, metadados e auditoria em **PostgreSQL**, armazenamento de arquivos em **MinIO**, fila de ingestão em **BullMQ** e cache de respostas em **Redis**.

## Stack

- **NestJS 10** · **TypeORM 0.3** · **PostgreSQL 16**
- **Qdrant** (busca vetorial) · **Redis 7** (cache + fila BullMQ) · **MinIO** (S3-compatível)
- **OpenAI** (embeddings + chat) · **LangChain** (`RecursiveCharacterTextSplitter`)
- **Swagger / OpenAPI** · **Jest** (unit + e2e com **Testcontainers**)

## Arquitetura

```mermaid
flowchart LR
  Client[Cliente] --> API[NestJS API]
  API --> PG[(PostgreSQL)]
  API --> MinIO[(MinIO)]
  API --> Redis[(Redis)]
  API --> Qdrant[(Qdrant)]
  Redis --> Worker[Worker BullMQ]
  Worker --> MinIO
  Worker --> Qdrant
  Worker --> PG
  API --> OpenAI[OpenAI]
  Worker --> OpenAI
```

**Fluxos principais**

1. **Upload** (`POST /documents`, `202 Accepted`) — persiste metadados no Postgres, grava o arquivo no MinIO e enfileira um job `ingest` com `jobId = versionId`.
2. **Ingestão** — worker baixa o arquivo, extrai texto (PDF/DOCX/TXT/HTML/MD), faz chunking (**1000 / overlap 200**), gera embeddings, faz upsert no Qdrant com payload rico (`documentId`, `versionId`, `productType`, `chunkIndex`, `page`...) e persiste `document_chunks`. Quando uma nova versão conclui com sucesso, os vetores da versão anteriormente indexada são purgados.
3. **Consulta** (`POST /query` ou `POST /query/stream`) — chave de cache (hash de pergunta + filtros) → embedding da pergunta → busca no Qdrant com filtro opcional → LLM com prompt restritivo → grava `query_logs`.

## Estrutura do projeto

```
src/
  app.module.ts            # Módulo raiz (Config + infra + features)
  main.ts                  # Bootstrap, ValidationPipe, filtro global, Swagger
  app.controller.ts        # Health
  common/                  # Interceptors e exception filters globais
  config/                  # configuration() e schema Joi
  infra/
    database/              # DataSource, TypeORM module, migrações
    qdrant/                # Cliente e operações de coleção/points
    storage/               # MinIO (S3-compatível)
    cache/                 # Cache Redis (respostas)
    queue/                 # BullMQ (fila de ingestão)
  modules/
    rag/                   # EmbeddingsService + LlmService (OpenAI)
    documents/             # CRUD de documentos + versões + worker de ingestão
    query/                 # Consulta RAG (JSON e SSE) + logs
  migrations/              # Migrações TypeORM
test/                      # Testes e2e (Testcontainers)
docs/                      # Design técnico e documentação complementar
```

## Pré-requisitos

- **Node.js 20+**
- **Docker / Docker Compose** (infra local e Testcontainers)

## Configuração

1. Copie o arquivo de ambiente:

   ```bash
   cp .env.example .env
   ```

2. Defina `OPENAI_API_KEY` e ajuste portas se necessário. Variáveis principais:

   | Grupo | Variáveis |
   |-------|-----------|
   | App | `NODE_ENV`, `PORT` |
   | OpenAI | `OPENAI_API_KEY`, `OPENAI_EMBEDDING_MODEL`, `OPENAI_CHAT_MODEL` |
   | Qdrant | `QDRANT_API_URL`, `QDRANT_COLLECTION` |
   | PostgreSQL | `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME` |
   | Redis | `REDIS_HOST`, `REDIS_PORT`, `REDIS_CACHE_DB` (0), `REDIS_QUEUE_DB` (1) |
   | MinIO | `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_USE_SSL`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` |
   | Upload | `UPLOAD_MAX_FILE_SIZE_BYTES` (default 20 MB) |

3. Suba a infraestrutura local (Postgres, Redis, MinIO, Qdrant + bucket inicial):

   ```bash
   docker compose up -d
   ```

4. Instale dependências e aplique as migrações:

   ```bash
   npm install
   npm run migration:run
   ```

5. Execute em modo desenvolvimento:

   ```bash
   npm run start:dev
   ```

- **API**: `http://localhost:3000` (ou `PORT` definido no `.env`)
- **Swagger**: `http://localhost:3000/api`
- **MinIO Console**: `http://localhost:9001` (usuário/senha padrão do `docker-compose.yml`)

## Scripts

| Comando | Descrição |
|---------|-----------|
| `npm run build` | Compilação (`nest build`) |
| `npm start` | Execução a partir de `dist/main.js` |
| `npm run start:dev` | Dev com watch |
| `npm run start:debug` | Dev com `--debug --watch` |
| `npm run lint` | ESLint com `--fix` |
| `npm test` | Testes unitários (Jest) |
| `npm run test:watch` | Unitários em watch |
| `npm run test:cov` | Unitários com cobertura |
| `npm run test:e2e` | E2E (Docker obrigatório para Testcontainers) |
| `npm run migration:run` | Aplica migrações TypeORM |
| `npm run migration:generate -- src/migrations/Nome` | Gera nova migração (DB acessível) |

## Endpoints principais

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/` | Health (`{ status: 'ok', service: 'rag-api' }`) |
| `GET` | `/health` | Health simples |
| `POST` | `/documents` | Upload (multipart) — **202** |
| `GET` | `/documents` | Lista documentos |
| `GET` | `/documents/:id` | Detalhe + versões |
| `POST` | `/documents/:id/versions` | Nova versão — **202** |
| `DELETE` | `/documents/:id` | Soft delete + purge Qdrant — **204** |
| `POST` | `/query` | Pergunta RAG (JSON) |
| `POST` | `/query/stream` | Resposta em SSE |

### Upload (`POST /documents`)

`multipart/form-data` — campos:

- **Obrigatórios:** `name`, `productType`, `file`
- **Opcionais:** `category`, `origin`, `effectiveDate` (ISO), `versionLabel`

Formatos aceitos: **PDF, DOCX, TXT, HTML, Markdown**. Limite padrão: **20 MB**.

Resposta imediata (`202`):

```json
{ "documentId": "uuid", "versionId": "uuid", "status": "PENDING" }
```

O status da versão (`PENDING` → `PROCESSED` | `FAILED`) pode ser consultado via `GET /documents/:id`.

### Query (`POST /query`)

```json
{
  "question": "Qual é a taxa mínima do produto X?",
  "topK": 5,
  "productType": "CDB",
  "versionId": "uuid-opcional"
}
```

Resposta:

```json
{
  "question": "...",
  "answer": "...",
  "sources": [
    { "fileName": "...", "versionLabel": "v1", "chunkIndex": 2, "page": 4, "score": 0.83 }
  ],
  "cacheHit": false,
  "latencyMs": 812,
  "model": "gpt-4o-mini"
}
```

Cache de respostas com TTL de 5 minutos (chave = hash SHA-256 de pergunta + filtros).

### Streaming (`POST /query/stream`)

Retorna **Server-Sent Events** no formato `data: <json>\n\n`:

1. `{ "type": "sources", "content": [...] }` — fontes recuperadas
2. N × `{ "type": "token", "content": "..." }` — tokens do LLM
3. `[DONE]` — marcador final

## Modelo de dados (PostgreSQL)

- **documents** — metadados do produto/documento; `current_version_id` aponta para a versão atualmente indexada.
- **document_versions** — arquivo no MinIO (`file_key`), `mime_type`, `status` (`PENDING`/`PROCESSED`/`FAILED`), `error_message`.
- **document_chunks** — índice de chunks, `section`, `page` e `qdrant_point_id`.
- **query_logs** — auditoria: pergunta, resposta, fontes (JSON), `cache_hit`, `latency_ms`, `model`.

## Observabilidade e robustez

- `LoggingInterceptor` registra método, rota e latência em `documents` e `query`.
- `HttpExceptionFilter` global padroniza o formato de erros.
- `ValidationPipe` com `whitelist`, `forbidNonWhitelisted` e `transform` em todas as rotas.
- Worker BullMQ com `concurrency: 2`; falhas marcam a versão como `FAILED` com `errorMessage`.

## Testes

- **Unitários**: `QueryService`, `ChunkerService`, `extractors` e smoke do `IngestionProcessor`.
- **E2E**: sobe **PostgreSQL** e **Redis** via Testcontainers; mocks para Qdrant/MinIO/worker quando necessário. Docker precisa estar em execução.

```bash
npm test            # unitários
npm run test:e2e    # e2e (Docker requerido)
```

## Documentação adicional

- [Design técnico (MVP)](docs/technical-design-rag-mvp.md)

## Licença

ISC
