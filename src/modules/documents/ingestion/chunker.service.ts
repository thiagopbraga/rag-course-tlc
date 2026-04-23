import { Injectable } from '@nestjs/common';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';

export interface ChunkPiece {
  text: string;
  page?: number;
  section?: string;
}

@Injectable()
export class ChunkerService {
  private readonly splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200,
  });

  async split(
    fullText: string,
    defaultPage?: number,
  ): Promise<ChunkPiece[]> {
    const chunks = await this.splitter.splitText(fullText);
    return chunks.map((text) => ({
      text,
      page: defaultPage,
    }));
  }
}
