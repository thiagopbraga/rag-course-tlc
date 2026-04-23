import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Document } from '../../modules/documents/entities/document.entity';
import { DocumentVersion } from '../../modules/documents/entities/document-version.entity';
import { DocumentChunk } from '../../modules/documents/entities/document-chunk.entity';
import { QueryLog } from '../../modules/query/entities/query-log.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isE2E = process.env.E2E_TEST === 'true';
        return {
          type: 'postgres' as const,
          host: config.getOrThrow<string>('database.host'),
          port: config.getOrThrow<number>('database.port'),
          username: config.getOrThrow<string>('database.username'),
          password: config.getOrThrow<string>('database.password'),
          database: config.getOrThrow<string>('database.name'),
          entities: [Document, DocumentVersion, DocumentChunk, QueryLog],
          synchronize: isE2E,
          migrations: isE2E
            ? []
            : [join(__dirname, '..', '..', 'migrations', '*.js')],
          migrationsRun: false,
          logging: process.env.NODE_ENV === 'development',
        };
      },
    }),
  ],
})
export class DatabaseModule {}
