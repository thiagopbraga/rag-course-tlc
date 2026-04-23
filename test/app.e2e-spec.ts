import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer } from '@testcontainers/redis';
import { AppModule } from '../src/app.module';
import { QdrantService } from '../src/infra/qdrant/qdrant.service';
import { StorageService } from '../src/infra/storage/storage.service';
import { INGESTION_QUEUE } from '../src/infra/queue/queue.module';
import { IngestionProcessor } from '../src/modules/documents/ingestion/ingestion.processor';
import type { Queue } from 'bullmq';

describe('App (e2e)', () => {
  let app: INestApplication;
  let pg: Awaited<ReturnType<PostgreSqlContainer['start']>>;
  let redis: Awaited<ReturnType<RedisContainer['start']>>;
  const mem = new Map<string, Buffer>();

  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('test')
      .withUsername('test')
      .withPassword('test')
      .start();
    redis = await new RedisContainer('redis:7-alpine').start();

    process.env.DATABASE_HOST = pg.getHost();
    process.env.DATABASE_PORT = String(pg.getMappedPort(5432));
    process.env.DATABASE_USER = 'test';
    process.env.DATABASE_PASSWORD = 'test';
    process.env.DATABASE_NAME = 'test';
    process.env.REDIS_HOST = redis.getHost();
    process.env.REDIS_PORT = String(redis.getPort());

    const queueMock = {
      add: jest.fn().mockResolvedValue(undefined),
    } as unknown as Queue;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(QdrantService)
      .useValue({
        onModuleInit: async () => {},
        upsertPoints: jest.fn(),
        search: jest.fn().mockResolvedValue([]),
        deleteByDocumentId: jest.fn(),
        deleteByVersionId: jest.fn(),
        getCollectionName: () => 'documents',
        client: {},
      })
      .overrideProvider(StorageService)
      .useValue({
        onModuleInit: async () => {},
        getBucket: () => 'documents',
        putObject: async (
          key: string,
          data: Buffer,
          _size?: number,
        ): Promise<void> => {
          mem.set(key, Buffer.isBuffer(data) ? data : Buffer.from(data));
        },
        getObjectBuffer: async (key: string): Promise<Buffer> => {
          const b = mem.get(key);
          if (!b) throw new Error(`missing ${key}`);
          return b;
        },
        removeObject: async () => {},
      })
      .overrideProvider(INGESTION_QUEUE)
      .useValue(queueMock)
      .overrideProvider(IngestionProcessor)
      .useValue({
        onModuleInit: () => {},
        onModuleDestroy: async () => {},
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  }, 180000);

  afterAll(async () => {
    await app?.close();
    await pg?.stop();
    await redis?.stop();
  });

  it('GET / retorna ok', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
      });
  });

  it('POST /documents aceita PDF e retorna 202', async () => {
    const pdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF',
      'utf-8',
    );
    const res = await request(app.getHttpServer())
      .post('/documents')
      .field('name', 'Teste')
      .field('productType', 'cartao')
      .attach('file', pdf, 'x.pdf')
      .expect(202);
    expect(res.body.documentId).toBeDefined();
    expect(res.body.versionId).toBeDefined();
  });
});
