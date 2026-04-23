import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import * as cheerio from 'cheerio';

export type SupportedMime =
  | 'application/pdf'
  | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  | 'text/plain'
  | 'text/html'
  | 'text/markdown';

export class UnsupportedMimeError extends Error {
  constructor(mime: string) {
    super(`Unsupported MIME type: ${mime}`);
    this.name = 'UnsupportedMimeError';
  }
}

export async function extractTextFromBuffer(
  buffer: Buffer,
  mimeType: string,
): Promise<{ text: string; pages?: number[] }> {
  const mime = mimeType.split(';')[0]?.trim().toLowerCase() ?? mimeType;

  switch (mime) {
    case 'application/pdf': {
      const data = await pdfParse(buffer);
      return { text: data.text };
    }
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
      const result = await mammoth.extractRawText({ buffer });
      return { text: result.value };
    }
    case 'text/plain':
    case 'text/markdown': {
      return { text: buffer.toString('utf-8') };
    }
    case 'text/html': {
      const $ = cheerio.load(buffer.toString('utf-8'));
      $('script, style, noscript').remove();
      return { text: $.root().text().replace(/\s+/g, ' ').trim() };
    }
    default:
      throw new UnsupportedMimeError(mimeType);
  }
}
