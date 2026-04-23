import { Test, type TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryService } from './query.service';
import { QdrantService } from '../../infra/qdrant/qdrant.service';
import { CacheRedisService } from '../../infra/cache/cache-redis.service';
import { EmbeddingsService } from '../rag/embeddings.service';
import { LlmService } from '../rag/llm.service';
import { QueryLog } from './entities/query-log.entity';

describe('QueryService', () => {
  let service: QueryService;

  beforeEach(async () => {
    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        QueryService,
        {
          provide: QdrantService,
          useValue: {
            search: jest.fn().mockResolvedValue([
              {
                id: '1',
                score: 0.9,
                payload: {
                  text: 'Contexto de teste',
                  fileName: 'doc.pdf',
                  versionLabel: 'v1',
                  chunkIndex: 0,
                  page: 1,
                },
              },
            ]),
          },
        },
        {
          provide: CacheRedisService,
          useValue: {
            getJson: jest.fn().mockResolvedValue(null),
            setJson: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: EmbeddingsService,
          useValue: {
            embedQuery: jest.fn().mockResolvedValue(new Array(1536).fill(0.01)),
          },
        },
        {
          provide: LlmService,
          useValue: {
            generateAnswer: jest.fn().mockResolvedValue('Resposta mock'),
            getModelName: () => 'gpt-test',
            streamAnswer: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(QueryLog),
          useValue: {
            create: jest.fn((x) => x),
            save: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = mod.get(QueryService);
  });

  it('retorna resposta e fontes', async () => {
    const res = await service.query({
      question: 'Qual é a taxa?',
      topK: 3,
    });
    expect(res.answer).toBe('Resposta mock');
    expect(res.sources.length).toBe(1);
    expect(res.cacheHit).toBe(false);
  });
});
