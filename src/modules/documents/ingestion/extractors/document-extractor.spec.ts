import { extractTextFromBuffer, UnsupportedMimeError } from './document-extractor';

describe('extractTextFromBuffer', () => {
  it('extrai texto de HTML', async () => {
    const buf = Buffer.from('<html><body><p>Olá mundo</p></body></html>');
    const { text } = await extractTextFromBuffer(buf, 'text/html');
    expect(text).toContain('Olá');
  });

  it('extrai texto plano', async () => {
    const { text } = await extractTextFromBuffer(
      Buffer.from('conteúdo'),
      'text/plain',
    );
    expect(text).toContain('conteúdo');
  });

  it('extrai markdown como texto', async () => {
    const { text } = await extractTextFromBuffer(
      Buffer.from('# Título'),
      'text/markdown',
    );
    expect(text).toContain('Título');
  });

  it('rejeita MIME desconhecido', async () => {
    await expect(
      extractTextFromBuffer(Buffer.from('x'), 'application/unknown'),
    ).rejects.toBeInstanceOf(UnsupportedMimeError);
  });
});
