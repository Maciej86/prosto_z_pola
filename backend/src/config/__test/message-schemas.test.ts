import { describe, it, expect } from 'vitest';
import { sendMessageSchema } from '../schemas';

describe('sendMessageSchema', () => {
  it('przyjmuje wiadomość z offerId', () => {
    const r = sendMessageSchema.safeParse({ offerId: 5, body: 'Cześć' });
    expect(r.success).toBe(true);
  });

  it('przyjmuje wiadomość z conversationId', () => {
    const r = sendMessageSchema.safeParse({ conversationId: 3, body: 'Hej' });
    expect(r.success).toBe(true);
  });

  it('odrzuca pustą treść', () => {
    const r = sendMessageSchema.safeParse({ offerId: 5, body: '   ' });
    expect(r.success).toBe(false);
  });

  it('odrzuca brak celu (ani offerId, ani conversationId)', () => {
    const r = sendMessageSchema.safeParse({ body: 'Hej' });
    expect(r.success).toBe(false);
  });

  it('odrzuca treść > 500 znaków', () => {
    const r = sendMessageSchema.safeParse({ offerId: 5, body: 'x'.repeat(501) });
    expect(r.success).toBe(false);
  });

  it('przyjmuje treść dokładnie 500 znaków', () => {
    const r = sendMessageSchema.safeParse({ offerId: 5, body: 'x'.repeat(500) });
    expect(r.success).toBe(true);
  });

  it('odrzuca podanie obu celów naraz', () => {
    const r = sendMessageSchema.safeParse({ offerId: 5, conversationId: 3, body: 'Hej' });
    expect(r.success).toBe(false);
  });

  it('przyjmuje wiadomość z farmerId', () => {
    const r = sendMessageSchema.safeParse({ farmerId: 7, body: 'Dzień dobry' });
    expect(r.success).toBe(true);
  });
  it('odrzuca podanie dwóch celów (farmerId + offerId)', () => {
    const r = sendMessageSchema.safeParse({ farmerId: 7, offerId: 5, body: 'Hej' });
    expect(r.success).toBe(false);
  });
  it('odrzuca trzy cele naraz', () => {
    const r = sendMessageSchema.safeParse({ farmerId: 7, offerId: 5, conversationId: 3, body: 'Hej' });
    expect(r.success).toBe(false);
  });
});
