import { describe, it, expect } from 'vitest';
import { createBroadcastSchema } from '../schemas';

describe('createBroadcastSchema', () => {
  it('akceptuje poprawne ogłoszenie', () => {
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: 'Przerwa', body: 'Jutro 2-3' }).success).toBe(true);
    expect(createBroadcastSchema.safeParse({ audience: 'farmers', subject: 'X', body: 'Y' }).success).toBe(true);
  });
  it('odrzuca zły audience', () => {
    expect(createBroadcastSchema.safeParse({ audience: 'admins', subject: 'X', body: 'Y' }).success).toBe(false);
  });
  it('odrzuca pusty temat/treść i przekroczone limity', () => {
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: '   ', body: 'Y' }).success).toBe(false);
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: 'X', body: '' }).success).toBe(false);
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: 'a'.repeat(161), body: 'Y' }).success).toBe(false);
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: 'X', body: 'a'.repeat(2001) }).success).toBe(false);
  });
});
