import { ChunkerService } from './chunker.service';

describe('ChunkerService', () => {
  it('divide texto longo em vários chunks', async () => {
    const svc = new ChunkerService();
    const text = 'palavra '.repeat(400);
    const chunks = await svc.split(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]?.text.length).toBeGreaterThan(0);
  });
});
