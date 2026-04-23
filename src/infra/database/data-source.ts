import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { join } from 'node:path';
import { Document } from '../../modules/documents/entities/document.entity';
import { DocumentVersion } from '../../modules/documents/entities/document-version.entity';
import { DocumentChunk } from '../../modules/documents/entities/document-chunk.entity';
import { QueryLog } from '../../modules/query/entities/query-log.entity';

config();

export default new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST ?? 'localhost',
  port: parseInt(process.env.DATABASE_PORT ?? '5432', 10),
  username: process.env.DATABASE_USER ?? 'postgres',
  password: process.env.DATABASE_PASSWORD ?? 'postgres',
  database: process.env.DATABASE_NAME ?? 'rag',
  entities: [Document, DocumentVersion, DocumentChunk, QueryLog],
  migrations: [join(__dirname, '../../migrations/*.{ts,js}')],
  synchronize: false,
});
