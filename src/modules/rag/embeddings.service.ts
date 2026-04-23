import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OpenAIEmbeddings } from '@langchain/openai';

@Injectable()
export class EmbeddingsService {
  private readonly embeddings: OpenAIEmbeddings;

  constructor(private readonly config: ConfigService) {
    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: this.config.getOrThrow<string>('openai.apiKey'),
      modelName: this.config.getOrThrow<string>('openai.embeddingModel'),
      maxRetries: 2,
      timeout: 30_000,
    });
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    return this.embeddings.embedDocuments(texts);
  }

  async embedQuery(text: string): Promise<number[]> {
    return this.embeddings.embedQuery(text);
  }
}
