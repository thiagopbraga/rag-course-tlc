import {
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  QdrantClient,
  type Schemas,
} from '@qdrant/js-client-rest';

const EMBEDDING_DIM = 1536;

@Injectable()
export class QdrantService implements OnModuleInit {
  private readonly logger = new Logger(QdrantService.name);
  readonly client: QdrantClient;
  private readonly collectionName: string;

  constructor(private readonly config: ConfigService) {
    const url = this.config.getOrThrow<string>('qdrant.url');
    this.collectionName = this.config.getOrThrow<string>('qdrant.collectionName');
    this.client = new QdrantClient({ url });
  }

  async onModuleInit(): Promise<void> {
    const collections = await this.client.getCollections();
    const exists = collections.collections.some(
      (c) => c.name === this.collectionName,
    );
    if (!exists) {
      await this.client.createCollection(this.collectionName, {
        vectors: {
          size: EMBEDDING_DIM,
          distance: 'Cosine',
        },
      });
      this.logger.log(`Collection '${this.collectionName}' created.`);
    } else {
      this.logger.log(`Collection '${this.collectionName}' already exists.`);
    }
  }

  getCollectionName(): string {
    return this.collectionName;
  }

  async upsertPoints(
    points: Schemas['PointStruct'][],
  ): Promise<void> {
    if (points.length === 0) return;
    await this.client.upsert(this.collectionName, {
      points,
      wait: true,
    });
  }

  async search(
    vector: number[],
    limit: number,
    filter?: Schemas['Filter'],
  ) {
    return this.client.search(this.collectionName, {
      vector,
      limit,
      with_payload: true,
      filter,
    });
  }

  /** Remove all points for a document (payload.documentId) */
  async deleteByDocumentId(documentId: string): Promise<void> {
    await this.client.delete(this.collectionName, {
      filter: {
        must: [
          {
            key: 'documentId',
            match: { value: documentId },
          },
        ],
      },
      wait: true,
    });
  }

  /** Remove points for a specific version */
  async deleteByVersionId(versionId: string): Promise<void> {
    await this.client.delete(this.collectionName, {
      filter: {
        must: [
          {
            key: 'versionId',
            match: { value: versionId },
          },
        ],
      },
      wait: true,
    });
  }
}
