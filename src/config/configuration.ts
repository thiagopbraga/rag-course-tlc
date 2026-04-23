export const configuration = () => ({
  port: parseInt(process.env.PORT ?? '3000', 10),
  openai: {
    apiKey: process.env.OPENAI_API_KEY ?? '',
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small',
    chatModel: process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini',
  },
  qdrant: {
    url: process.env.QDRANT_API_URL ?? 'http://localhost:6333',
    collectionName: process.env.QDRANT_COLLECTION ?? 'documents',
  },
  database: {
    host: process.env.DATABASE_HOST ?? 'localhost',
    port: parseInt(process.env.DATABASE_PORT ?? '5432', 10),
    username: process.env.DATABASE_USER ?? 'postgres',
    password: process.env.DATABASE_PASSWORD ?? 'postgres',
    name: process.env.DATABASE_NAME ?? 'rag',
  },
  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
    cacheDb: parseInt(process.env.REDIS_CACHE_DB ?? '0', 10),
    queueDb: parseInt(process.env.REDIS_QUEUE_DB ?? '1', 10),
  },
  minio: {
    endPoint: process.env.MINIO_ENDPOINT ?? 'localhost',
    port: parseInt(process.env.MINIO_PORT ?? '9000', 10),
    useSSL: process.env.MINIO_USE_SSL === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY ?? 'minio',
    secretKey: process.env.MINIO_SECRET_KEY ?? 'minio12345',
    bucket: process.env.MINIO_BUCKET ?? 'documents',
  },
  upload: {
    maxFileSizeBytes: parseInt(
      process.env.UPLOAD_MAX_FILE_SIZE_BYTES ?? String(20 * 1024 * 1024),
      10,
    ),
  },
});
