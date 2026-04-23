import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Job, Worker } from 'bullmq';
import { v4 as uuidv4 } from 'uuid';
import { INGESTION_QUEUE_NAME } from '../../../infra/queue/queue.constants';
import { StorageService } from '../../../infra/storage/storage.service';
import { QdrantService } from '../../../infra/qdrant/qdrant.service';
import { EmbeddingsService } from '../../rag/embeddings.service';
import { ChunkerService } from './chunker.service';
import { extractTextFromBuffer } from './extractors/document-extractor';
import { Document } from '../entities/document.entity';
import {
  DocumentVersion,
  DocumentVersionProcessingStatus,
} from '../entities/document-version.entity';
import { DocumentChunk } from '../entities/document-chunk.entity';

export interface IngestionJobData {
  versionId: string;
}

@Injectable()
export class IngestionProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IngestionProcessor.name);
  private worker!: Worker;

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(DocumentVersion)
    private readonly versionRepo: Repository<DocumentVersion>,
    @InjectRepository(Document)
    private readonly docRepo: Repository<Document>,
    @InjectRepository(DocumentChunk)
    private readonly chunkRepo: Repository<DocumentChunk>,
    private readonly storage: StorageService,
    private readonly qdrant: QdrantService,
    private readonly embeddings: EmbeddingsService,
    private readonly chunker: ChunkerService,
    private readonly dataSource: DataSource,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<IngestionJobData>(
      INGESTION_QUEUE_NAME,
      async (job: Job<IngestionJobData>) => this.processJob(job),
      {
        connection: {
          host: this.config.getOrThrow<string>('redis.host'),
          port: this.config.getOrThrow<number>('redis.port'),
          db: this.config.getOrThrow<number>('redis.queueDb'),
        },
        concurrency: 2,
      },
    );
    this.worker.on('failed', (job, err) => {
      this.logger.error(
        `Job ${job?.id} failed: ${err instanceof Error ? err.message : err}`,
      );
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }

  private async processJob(job: Job<IngestionJobData>): Promise<void> {
    const { versionId } = job.data;
    const version = await this.versionRepo.findOne({
      where: { id: versionId },
      relations: ['document'],
    });
    if (!version) {
      this.logger.warn(`Version ${versionId} not found`);
      return;
    }

    const document = version.document;
    if (!document) {
      throw new Error(`Document missing for version ${versionId}`);
    }

    try {
      const buffer = await this.storage.getObjectBuffer(version.fileKey);
      const { text } = await extractTextFromBuffer(buffer, version.mimeType);
      if (!text.trim()) {
        throw new Error('No text extracted from document');
      }

      const pieces = await this.chunker.split(text);
      if (pieces.length === 0) {
        throw new Error('No chunks generated');
      }

      const texts = pieces.map((p) => p.text);
      const vectors = await this.embeddings.embedDocuments(texts);

      const points = pieces.map((piece, idx) => {
        const vector = vectors[idx];
        if (!vector?.length) {
          throw new Error(`Embedding missing for chunk ${idx}`);
        }
        const pointId = uuidv4();
        return {
          id: pointId,
          vector,
          payload: {
            text: piece.text,
            documentId: document.id,
            versionId: version.id,
            fileName: document.name,
            productType: document.productType,
            versionLabel: version.versionLabel,
            chunkIndex: idx,
            page: piece.page ?? null,
            section: piece.section ?? null,
          },
        };
      });

      await this.qdrant.upsertPoints(points);

      await this.dataSource.transaction(async (manager) => {
        const prevCurrentId = document.currentVersionId;

        if (prevCurrentId && prevCurrentId !== version.id) {
          await this.qdrant.deleteByVersionId(prevCurrentId);
          await manager.delete(DocumentChunk, { versionId: prevCurrentId });
        }

        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          if (!p) continue;
          const chunk = manager.create(DocumentChunk, {
            documentId: document.id,
            versionId: version.id,
            chunkIndex: i,
            section:
              typeof p.payload?.section === 'string'
                ? p.payload.section
                : null,
            page:
              typeof p.payload?.page === 'number' ? p.payload.page : null,
            qdrantPointId: String(p.id),
          });
          await manager.save(chunk);
        }

        version.status = DocumentVersionProcessingStatus.PROCESSED;
        version.errorMessage = null;
        await manager.save(version);

        document.currentVersionId = version.id;
        await manager.save(document);
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      version.status = DocumentVersionProcessingStatus.FAILED;
      version.errorMessage = msg;
      await this.versionRepo.save(version);
      throw err;
    }
  }
}
