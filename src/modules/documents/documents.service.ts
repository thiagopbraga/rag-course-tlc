import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Queue } from 'bullmq';
import { extname } from 'node:path';
import type { Express } from 'express';
import { INGESTION_QUEUE } from '../../infra/queue/queue.module';
import { StorageService } from '../../infra/storage/storage.service';
import { QdrantService } from '../../infra/qdrant/qdrant.service';
import { Document } from './entities/document.entity';
import {
  DocumentVersion,
  DocumentVersionProcessingStatus,
} from './entities/document-version.entity';
import { CreateDocumentDto } from './dto/create-document.dto';
import { CreateVersionDto } from './dto/create-version.dto';

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/html',
  'text/markdown',
]);

@Injectable()
export class DocumentsService {
  constructor(
    @InjectRepository(Document)
    private readonly docRepo: Repository<Document>,
    @InjectRepository(DocumentVersion)
    private readonly versionRepo: Repository<DocumentVersion>,
    @Inject(INGESTION_QUEUE) private readonly ingestionQueue: Queue,
    private readonly storage: StorageService,
    private readonly qdrant: QdrantService,
    private readonly config: ConfigService,
  ) {}

  private assertMime(mime: string): void {
    const base = mime.split(';')[0]?.trim().toLowerCase() ?? mime;
    if (!ALLOWED_MIMES.has(base)) {
      throw new BadRequestException(
        `Tipo de arquivo não suportado: ${mime}. Permitidos: PDF, DOCX, TXT, HTML, MD.`,
      );
    }
  }

  private buildObjectKey(documentId: string, versionId: string, originalName: string): string {
    const ext = extname(originalName) || '';
    return `${documentId}/${versionId}${ext}`;
  }

  async createDocument(
    file: Express.Multer.File | undefined,
    dto: CreateDocumentDto,
  ): Promise<{
    documentId: string;
    versionId: string;
    status: string;
  }> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Arquivo obrigatório');
    }
    this.assertMime(file.mimetype);

    const document = this.docRepo.create({
      name: dto.name,
      productType: dto.productType,
      category: dto.category ?? null,
      origin: dto.origin ?? null,
      currentVersionId: null,
    });
    await this.docRepo.save(document);

    const version = this.versionRepo.create({
      documentId: document.id,
      versionLabel: dto.versionLabel ?? 'v1',
      fileKey: 'pending',
      mimeType: file.mimetype.split(';')[0]?.trim() ?? file.mimetype,
      effectiveDate: dto.effectiveDate ? new Date(dto.effectiveDate) : null,
      status: DocumentVersionProcessingStatus.PENDING,
    });
    await this.versionRepo.save(version);
    version.fileKey = this.buildObjectKey(document.id, version.id, file.originalname);
    await this.versionRepo.save(version);

    await this.storage.putObject(
      version.fileKey,
      file.buffer,
      file.size,
      { 'Content-Type': version.mimeType },
    );

    await this.ingestionQueue.add(
      'ingest',
      { versionId: version.id },
      { jobId: version.id },
    );

    return {
      documentId: document.id,
      versionId: version.id,
      status: 'PENDING',
    };
  }

  async addVersion(
    documentId: string,
    file: Express.Multer.File | undefined,
    dto: CreateVersionDto,
  ): Promise<{ documentId: string; versionId: string; status: string }> {
    const document = await this.docRepo.findOne({ where: { id: documentId } });
    if (!document) {
      throw new NotFoundException('Documento não encontrado');
    }
    if (!file?.buffer?.length) {
      throw new BadRequestException('Arquivo obrigatório');
    }
    this.assertMime(file.mimetype);

    const version = this.versionRepo.create({
      documentId: document.id,
      versionLabel:
        dto.versionLabel ?? `v-${new Date().toISOString().slice(0, 10)}`,
      fileKey: 'pending',
      mimeType: file.mimetype.split(';')[0]?.trim() ?? file.mimetype,
      effectiveDate: dto.effectiveDate ? new Date(dto.effectiveDate) : null,
      status: DocumentVersionProcessingStatus.PENDING,
    });
    await this.versionRepo.save(version);
    version.fileKey = this.buildObjectKey(document.id, version.id, file.originalname);
    await this.versionRepo.save(version);

    await this.storage.putObject(
      version.fileKey,
      file.buffer,
      file.size,
      { 'Content-Type': version.mimeType },
    );

    await this.ingestionQueue.add(
      'ingest',
      { versionId: version.id },
      { jobId: version.id },
    );

    return {
      documentId: document.id,
      versionId: version.id,
      status: 'PENDING',
    };
  }

  async listDocuments(): Promise<Document[]> {
    return this.docRepo.find({
      order: { createdAt: 'DESC' },
    });
  }

  async getDocument(id: string): Promise<{
    document: Document;
    versions: DocumentVersion[];
  }> {
    const document = await this.docRepo.findOne({ where: { id } });
    if (!document) {
      throw new NotFoundException('Documento não encontrado');
    }
    const versions = await this.versionRepo.find({
      where: { documentId: id },
      order: { createdAt: 'DESC' },
    });
    return { document, versions };
  }

  async softDeleteDocument(id: string): Promise<void> {
    const document = await this.docRepo.findOne({ where: { id } });
    if (!document) {
      throw new NotFoundException('Documento não encontrado');
    }
    await this.docRepo.softRemove(document);
    await this.qdrant.deleteByDocumentId(id);
  }
}
