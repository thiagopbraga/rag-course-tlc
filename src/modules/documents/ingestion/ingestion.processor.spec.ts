import { Test, type TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { IngestionProcessor } from './ingestion.processor';
import { DocumentVersion } from '../entities/document-version.entity';
import { Document } from '../entities/document.entity';
import { DocumentChunk } from '../entities/document-chunk.entity';
import { StorageService } from '../../../infra/storage/storage.service';
import { QdrantService } from '../../../infra/qdrant/qdrant.service';
import { EmbeddingsService } from '../../rag/embeddings.service';
import { ChunkerService } from './chunker.service';
import { ConfigService } from '@nestjs/config';

describe('IngestionProcessor', () => {
  it('instancia com dependências mockadas', async () => {
    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        IngestionProcessor,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (k: string) => {
              if (k === 'redis.host') return 'localhost';
              if (k === 'redis.port') return 6379;
              if (k === 'redis.queueDb') return 1;
              return '';
            },
          },
        },
        {
          provide: getRepositoryToken(DocumentVersion),
          useValue: {},
        },
        {
          provide: getRepositoryToken(Document),
          useValue: {},
        },
        {
          provide: getRepositoryToken(DocumentChunk),
          useValue: {},
        },
        {
          provide: StorageService,
          useValue: {},
        },
        {
          provide: QdrantService,
          useValue: {},
        },
        {
          provide: EmbeddingsService,
          useValue: {},
        },
        {
          provide: ChunkerService,
          useValue: {},
        },
        {
          provide: DataSource,
          useValue: { transaction: jest.fn() },
        },
      ],
    }).compile();

    const p = mod.get(IngestionProcessor);
    expect(p).toBeDefined();
  });
});
