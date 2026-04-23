import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { Document } from './entities/document.entity';
import { DocumentVersion } from './entities/document-version.entity';
import { DocumentChunk } from './entities/document-chunk.entity';
import { IngestionProcessor } from './ingestion/ingestion.processor';
import { ChunkerService } from './ingestion/chunker.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Document, DocumentVersion, DocumentChunk]),
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService, IngestionProcessor, ChunkerService],
})
export class DocumentsModule {}
