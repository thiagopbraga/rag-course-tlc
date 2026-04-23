# RAG — API (NestJS)

Sistema **RAG** (Retrieval-Augmented Generation) para documentos de produtos financeiros: upload assíncrono, indexação em **Qdrant**, metadados e auditoria em **PostgreSQL**, arquivos em **MinIO**, fila **BullMQ** e cache **Redis**.

## Stack

- **NestJS** · **TypeORM** · **PostgreSQL**
- **Qdrant** (vetores) · **Redis** (cache + fila) · **MinIO** (S3-compatible)
- **OpenAI** (embeddings + chat) · **LangChain** (text splitters / chains)

## Pré-requisitos

- Node.js 20+
- Docker / Docker Compose

## Configuração

1. Copie o ambiente:

   ```bash
   cp .env.example .env
   ```

2. Defina `OPENAI_API_KEY` e ajuste portas se necessário.

3. Suba os serviços:

   ```bash
   docker compose up -d
   ```

4. Instale dependências e migrações:

   ```bash
   npm install
   npm run migration:run
   ```

5. Desenvolvimento:

   ```bash
   npm run start:dev
   ```

- API: `http://localhost:3000` (ou `PORT` no `.env`)
- Swagger: `http://localhost:3000/api`

## Scripts

| Comando | Descrição |
|--------|-----------|
| `npm run build` | Compilação |
| `npm run start:dev` | Dev com watch |
| `npm run lint` | ESLint |
| `npm test` | Testes unitários |
| `npm run test:e2e` | Testes e2e (Docker necessário para Testcontainers) |
| `npm run migration:run` | Aplica migrações TypeORM |
| `npm run migration:generate -- src/migrations/Nome` | Gera nova migração (com DB acessível) |

## Endpoints principais

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/` | Health |
| `POST` | `/documents` | Upload (multipart) — **202** |
| `GET` | `/documents` | Lista documentos |
| `GET` | `/documents/:id` | Detalhe + versões |
| `POST` | `/documents/:id/versions` | Nova versão — **202** |
| `DELETE` | `/documents/:id` | Soft delete + purge Qdrant |
| `POST` | `/query` | Pergunta RAG (JSON) |
| `POST` | `/query/stream` | Resposta em SSE |

### Upload (`POST /documents`)

Campos de formulário: `name`, `productType`, opcionais `category`, `origin`, `effectiveDate`, `versionLabel`, arquivo `file`.

Formatos: PDF, DOCX, TXT, HTML, Markdown.

## Documentação adicional

- [Design técnico (MVP)](docs/technical-design-rag-mvp.md)

## Licença

ISC
