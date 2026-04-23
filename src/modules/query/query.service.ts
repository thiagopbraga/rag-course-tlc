import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'node:crypto';
import type { Response } from 'express';
import type { Schemas } from '@qdrant/js-client-rest';
import { QdrantService } from '../../infra/qdrant/qdrant.service';
import { CacheRedisService } from '../../infra/cache/cache-redis.service';
import { EmbeddingsService } from '../rag/embeddings.service';
import { LlmService } from '../rag/llm.service';
import { QueryLog } from './entities/query-log.entity';
import type { QueryDto } from './dto/query.dto';

const CACHE_TTL_SEC = 300;

export interface SourceRef {
  fileName: string;
  versionLabel?: string;
  chunkIndex?: number;
  page?: number;
  score?: number;
}

export interface RagAnswer {
  question: string;
  answer: string;
  sources: SourceRef[];
  cacheHit: boolean;
  latencyMs: number;
  model: string;
}

@Injectable()
export class QueryService {
  constructor(
    private readonly qdrant: QdrantService,
    private readonly cache: CacheRedisService,
    private readonly embeddings: EmbeddingsService,
    private readonly llm: LlmService,
    @InjectRepository(QueryLog)
    private readonly logRepo: Repository<QueryLog>,
  ) {}

  private cacheKey(dto: QueryDto): string {
    const payload = {
      q: dto.question.trim(),
      topK: dto.topK ?? 5,
      productType: dto.productType ?? null,
      versionId: dto.versionId ?? null,
    };
    return createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');
  }

  buildFilter(dto: QueryDto): Schemas['Filter'] | undefined {
    const must: Schemas['Condition'][] = [];
    if (dto.productType) {
      must.push({
        key: 'productType',
        match: { value: dto.productType },
      });
    }
    if (dto.versionId) {
      must.push({
        key: 'versionId',
        match: { value: dto.versionId },
      });
    }
    if (must.length === 0) return undefined;
    return { must };
  }

  async query(dto: QueryDto): Promise<RagAnswer> {
    const started = Date.now();
    const key = this.cacheKey(dto);
    const cached = await this.cache.getJson<RagAnswer>(key);
    if (cached) {
      const latencyMs = Date.now() - started;
      await this.persistLog({
        question: dto.question,
        answer: cached.answer,
        sources: cached.sources as unknown as Record<string, unknown>[],
        cacheHit: true,
        latencyMs,
        model: this.llm.getModelName(),
      });
      return { ...cached, cacheHit: true, latencyMs };
    }

    const vector = await this.embeddings.embedQuery(dto.question);
    const topK = dto.topK ?? 5;
    const filter = this.buildFilter(dto);
    const hits = await this.qdrant.search(vector, topK, filter);

    if (hits.length === 0) {
      const answer =
        'Desculpe, não consegui encontrar informações relevantes para sua pergunta.';
      const latencyMs = Date.now() - started;
      await this.persistLog({
        question: dto.question,
        answer,
        sources: [],
        cacheHit: false,
        latencyMs,
        model: this.llm.getModelName(),
      });
      return {
        question: dto.question,
        answer,
        sources: [],
        cacheHit: false,
        latencyMs,
        model: this.llm.getModelName(),
      };
    }

    const context = hits
      .map((h, i) => {
        const text = (h.payload?.text as string) ?? '';
        return `[${i + 1}]: ${text}`;
      })
      .join('\n\n');

    const answer = await this.llm.generateAnswer(context, dto.question);

    const sources: SourceRef[] = hits.map((h) => ({
      fileName: (h.payload?.fileName as string) ?? '',
      versionLabel: h.payload?.versionLabel as string | undefined,
      chunkIndex: h.payload?.chunkIndex as number | undefined,
      page: h.payload?.page as number | undefined,
      score: h.score,
    }));

    const latencyMs = Date.now() - started;
    const model = this.llm.getModelName();

    const result: RagAnswer = {
      question: dto.question,
      answer,
      sources,
      cacheHit: false,
      latencyMs,
      model,
    };

    await this.cache.setJson(key, result, CACHE_TTL_SEC);

    await this.persistLog({
      question: dto.question,
      answer,
      sources: sources as unknown as Record<string, unknown>[],
      cacheHit: false,
      latencyMs,
      model,
    });

    return result;
  }

  async persistLog(entry: {
    question: string;
    answer: string;
    sources: Record<string, unknown>[];
    cacheHit: boolean;
    latencyMs: number;
    model: string;
  }): Promise<void> {
    const row = this.logRepo.create({
      question: entry.question,
      answer: entry.answer,
      sources: entry.sources,
      cacheHit: entry.cacheHit,
      latencyMs: entry.latencyMs,
      model: entry.model,
    });
    await this.logRepo.save(row);
  }

  async streamQuery(dto: QueryDto, res: Response): Promise<void> {
    const started = Date.now();
    const vector = await this.embeddings.embedQuery(dto.question);
    const topK = dto.topK ?? 5;
    const filter = this.buildFilter(dto);
    const hits = await this.qdrant.search(vector, topK, filter);

    if (hits.length === 0) {
      res.write(
        `data: ${JSON.stringify({
          answer:
            'Desculpe, não consegui encontrar informações relevantes para sua pergunta.',
        })}\n\n`,
      );
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    const sources: SourceRef[] = hits.map((h) => ({
      fileName: (h.payload?.fileName as string) ?? '',
      versionLabel: h.payload?.versionLabel as string | undefined,
      chunkIndex: h.payload?.chunkIndex as number | undefined,
      page: h.payload?.page as number | undefined,
      score: h.score,
    }));

    res.write(
      `data: ${JSON.stringify({ type: 'sources', content: sources })}\n\n`,
    );

    const context = hits
      .map((h, i) => {
        const text = (h.payload?.text as string) ?? '';
        return `[${i + 1}]: ${text}`;
      })
      .join('\n\n');

    const stream = await this.llm.streamAnswer(context, dto.question);
    for await (const chunk of stream) {
      res.write(
        `data: ${JSON.stringify({ type: 'token', content: chunk })}\n\n`,
      );
    }

    const latencyMs = Date.now() - started;
    await this.persistLog({
      question: dto.question,
      answer: '[stream]',
      sources: sources as unknown as Record<string, unknown>[],
      cacheHit: false,
      latencyMs,
      model: this.llm.getModelName(),
    });

    res.write('data: [DONE]\n\n');
    res.end();
  }
}
