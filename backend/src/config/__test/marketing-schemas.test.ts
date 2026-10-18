import { describe, it, expect } from 'vitest';
import { aiModelCreateSchema, marketingPostCreateSchema, radarSourceSchema, replyGenerateSchema } from '../schemas';

describe('schematy marketingu', () => {
  it('model AI: wymaga HTTPS, http tylko dla localhost (Ollama)', () => {
    const base = { label: 'Groq', provider: 'groq', model: 'llama' };
    expect(aiModelCreateSchema.safeParse({ ...base, baseUrl: 'https://api.groq.com/openai/v1' }).success).toBe(true);
    expect(aiModelCreateSchema.safeParse({ ...base, baseUrl: 'http://localhost:11434/v1' }).success).toBe(true);
    expect(aiModelCreateSchema.safeParse({ ...base, baseUrl: 'http://api.groq.com/openai/v1' }).success).toBe(false);
    expect(aiModelCreateSchema.safeParse({ ...base, provider: 'nieznany', baseUrl: 'https://x.pl' }).success).toBe(false);
  });

  it('post: ścieżka na naszej stronie, unikalne kanały, kampania w konwencji UTM', () => {
    const ok = marketingPostCreateSchema.safeParse({
      title: 'Truskawki', brief: 'Fakty', linkPath: '/kupuj?dla=x', utmCampaign: 'Samozbiory-2027', channels: ['x', 'instagram'],
    });
    expect(ok.success && ok.data.utmCampaign).toBe('samozbiory-2027');
    expect(marketingPostCreateSchema.safeParse({ title: 't', brief: 'b', linkPath: 'https://obca.pl', channels: ['x'] }).success).toBe(false);
    expect(marketingPostCreateSchema.safeParse({ title: 't', brief: 'b', linkPath: '//evil.example/x', channels: ['x'] }).success).toBe(false);
    expect(marketingPostCreateSchema.safeParse({ title: 't', brief: 'b', linkPath: '/\\evil.example/x', channels: ['x'] }).success).toBe(false);
    expect(marketingPostCreateSchema.safeParse({ title: 't', brief: 'b', channels: ['x', 'x'] }).success).toBe(false);
    expect(marketingPostCreateSchema.safeParse({ title: 't', brief: 'b', channels: [] }).success).toBe(false);
  });

  it('asystent: znany cel i niepusty post; radar: tylko http(s)', () => {
    expect(replyGenerateSchema.safeParse({ postText: 'Gdzie kupić miód?', goal: 'answer' }).success).toBe(true);
    expect(replyGenerateSchema.safeParse({ postText: '', goal: 'answer' }).success).toBe(false);
    expect(replyGenerateSchema.safeParse({ postText: 'x', goal: 'spam' }).success).toBe(false);
    expect(radarSourceSchema.safeParse({ name: 'n', url: 'ftp://x.pl', kind: 'rss' }).success).toBe(false);
  });
});
