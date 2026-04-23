import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { validationSchema } from './config/validation.schema';
import { configuration } from './config/configuration';
import { DatabaseModule } from './infra/database/database.module';
import { QdrantModule } from './infra/qdrant/qdrant.module';
import { StorageModule } from './infra/storage/storage.module';
import { CacheInfraModule } from './infra/cache/cache.module';
import { QueueModule } from './infra/queue/queue.module';
import { RagModule } from './modules/rag/rag.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { QueryModule } from './modules/query/query.module';

@Module({
  controllers: [AppController],
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema,
      validationOptions: { abortEarly: false },
    }),
    DatabaseModule,
    QdrantModule,
    StorageModule,
    CacheInfraModule,
    QueueModule,
    RagModule,
    DocumentsModule,
    QueryModule,
  ],
})
export class AppModule {}
