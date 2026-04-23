# 🧱 1. Arquitetura Geral (nível de serviços)

```mermaid
flowchart LR
    A[Client / Frontend] --> B[API Gateway]

    B --> C[Auth Service]
    B --> D[Query Service]
    B --> E[Document Service]

    E --> F[Storage (S3/MinIO)]
    E --> G[Ingestion Queue]

    G --> H[Ingestion Worker]
    H --> I[Processing Pipeline]
    I --> J[Embedding Service]
    J --> K[Vector DB]

    D --> K
    D --> L[LLM Service]

    D --> M[(Cache Redis)]
    D --> N[(Relational DB - Metadata)]

    H --> N
    E --> N
```

---

## 🔍 Explicação dos blocos

### API Gateway

* Centraliza requisições
* Pode fazer rate limiting e logging

---

### Query Service (core do RAG)

Responsável por:

* Receber pergunta
* Buscar contexto
* Montar prompt
* Chamar LLM

---

### Document Service

Responsável por:

* Upload
* Versionamento
* Metadados

---

### Ingestion Worker

* Processa documentos async
* Evita travar API

---

### Vector DB

* Busca semântica (similaridade)

---

### Relational DB (Postgres)

* Metadados estruturados
* Versionamento
* Auditoria

---

### Cache (Redis)

* Respostas frequentes
* Redução de custo com LLM

---

# 📥 2. Fluxo de Ingestão de Documentos

```mermaid
sequenceDiagram
    participant U as User
    participant API as API Gateway
    participant DOC as Document Service
    participant S3 as Storage
    participant Q as Queue
    participant W as Worker
    participant P as Processing
    participant EMB as Embeddings
    participant VDB as Vector DB
    participant DB as Metadata DB

    U->>API: Upload documento
    API->>DOC: encaminha request
    DOC->>S3: salva arquivo bruto
    DOC->>DB: salva metadata (versão, produto)
    DOC->>Q: publica job de ingestão

    Q->>W: consome job
    W->>P: extrai texto

    P->>P: limpeza + chunking
    P->>EMB: gera embeddings

    EMB->>VDB: armazena vetores
    W->>DB: atualiza status (processado)
```

---

## ⚠️ Pontos críticos aqui

* **Idempotência**: evitar processar o mesmo documento 2x
* **Versionamento**:

  * `document_id`
  * `version`
* **Chunk tagging**:

```json
{
  "doc_id": "123",
  "version": "v2",
  "produto": "cartao_credito",
  "secao": "taxas",
  "vigencia": "2025-01-01"
}
```

---

# 🔎 3. Fluxo de Consulta (RAG)

```mermaid
sequenceDiagram
    participant U as User
    participant API as API Gateway
    participant QRY as Query Service
    participant CACHE as Redis
    participant VDB as Vector DB
    participant DB as Metadata DB
    participant LLM as LLM Service

    U->>API: Pergunta
    API->>QRY: request

    QRY->>CACHE: verifica cache
    alt Cache hit
        CACHE-->>QRY: resposta
        QRY-->>API: resposta
    else Cache miss
        QRY->>VDB: busca top-K chunks
        QRY->>DB: aplica filtros (produto, versão)

        QRY->>QRY: monta prompt

        QRY->>LLM: envia contexto + pergunta
        LLM-->>QRY: resposta

        QRY->>CACHE: salva resposta
        QRY-->>API: resposta final
    end
```

---

## 🧠 Estrutura do Prompt (crítico)

Exemplo realista:

```text
Você é um assistente especializado em produtos financeiros.

Use APENAS as informações abaixo para responder.

Se a resposta não estiver no contexto, diga:
"Não encontrei essa informação nos documentos disponíveis."

Contexto:
---
[chunk 1]
[chunk 2]
[chunk 3]
---

Pergunta:
{user_question}

Resposta:
```

---

# 🧩 4. Estrutura de Dados (Detalhada)

## 📌 Tabela: documents

```sql
documents (
  id UUID,
  name TEXT,
  product_type TEXT,
  version TEXT,
  created_at TIMESTAMP,
  status TEXT
)
```

---

## 📌 Tabela: document_chunks

```sql
document_chunks (
  id UUID,
  document_id UUID,
  chunk_text TEXT,
  embedding VECTOR,
  section TEXT,
  created_at TIMESTAMP
)
```

---

## 📌 Tabela: query_logs

```sql
query_logs (
  id UUID,
  question TEXT,
  response TEXT,
  sources JSONB,
  created_at TIMESTAMP
)
```

---

# ⚙️ 5. Deploy (visão prática)

```mermaid
flowchart TB
    subgraph Backend
        API[API Services]
        WORKER[Workers]
    end

    subgraph Data
        PG[(Postgres)]
        REDIS[(Redis)]
        VDB[(Vector DB)]
        S3[(Object Storage)]
    end

    subgraph AI
        LLM[LLM API]
        EMB[Embedding API]
    end

    API --> PG
    API --> REDIS
    API --> VDB
    API --> LLM

    WORKER --> EMB
    WORKER --> VDB
    WORKER --> S3

    API --> S3
```

---

# 🚀 6. Decisões Arquiteturais Importantes

## 1. Separar ingestão de consulta

Evita gargalo e melhora escala.

---

## 2. Metadata filtering (ESSENCIAL)

Sem isso:

> você mistura produtos diferentes e gera resposta errada

---

## 3. Hybrid Search (recomendado)

* Vetorial + keyword (BM25)
* melhora precisão em termos financeiros

---

## 4. Source Attribution

Sempre retornar:

```json
{
  "resposta": "...",
  "fontes": [
    {
      "documento": "manual_cartao_v2.pdf",
      "secao": "Taxas"
    }
  ]
}
```

---

# 📈 7. Evoluções futuras (nível avançado)

* RAG com **re-ranking (Cross Encoder)**
* RAG com **multi-query expansion**
* **Graph RAG** (relacionamento entre produtos)
* Fine-tuning interno
* Avaliação automática (RAGAS)

---

Se quiser, o próximo passo mais útil pra você como engenheiro é:

👉 montar um **MVP implementável (com código)**
ou
👉 definir **decisões tecnológicas reais (ex: NestJS vs FastAPI + Qdrant vs pgvector)**

Qual você quer seguir?
