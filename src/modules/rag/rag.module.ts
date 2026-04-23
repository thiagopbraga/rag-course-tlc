import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EmbeddingsService } from './embeddings.service';
import { LlmService } from './llm.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [EmbeddingsService, LlmService],
  exports: [EmbeddingsService, LlmService],
})
export class RagModule {}
