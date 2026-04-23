import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Minio from 'minio';
import { Readable } from 'node:stream';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private client!: Minio.Client;
  private bucket!: string;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const endPoint = this.config.getOrThrow<string>('minio.endPoint');
    const port = this.config.getOrThrow<number>('minio.port');
    const useSSL = this.config.getOrThrow<boolean>('minio.useSSL');
    this.bucket = this.config.getOrThrow<string>('minio.bucket');

    this.client = new Minio.Client({
      endPoint,
      port,
      useSSL,
      accessKey: this.config.getOrThrow<string>('minio.accessKey'),
      secretKey: this.config.getOrThrow<string>('minio.secretKey'),
    });

    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) {
      await this.client.makeBucket(this.bucket, 'us-east-1');
      this.logger.log(`MinIO bucket '${this.bucket}' created.`);
    }
  }

  getBucket(): string {
    return this.bucket;
  }

  async putObject(
    objectName: string,
    data: Readable | Buffer,
    size?: number,
    metaData?: Record<string, string>,
  ): Promise<void> {
    const len = Buffer.isBuffer(data) ? data.length : size;
    await this.client.putObject(this.bucket, objectName, data, len, metaData);
  }

  async getObjectBuffer(objectName: string): Promise<Buffer> {
    const stream = await this.client.getObject(this.bucket, objectName);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async removeObject(objectName: string): Promise<void> {
    await this.client.removeObject(this.bucket, objectName);
  }
}
