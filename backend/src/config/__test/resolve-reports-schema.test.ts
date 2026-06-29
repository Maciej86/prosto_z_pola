import { describe, it, expect } from 'vitest';
import { resolveReportsSchema } from '../schemas';

describe('resolveReportsSchema', () => {
  it('akceptuje poprawne domknięcie', () => {
    expect(resolveReportsSchema.safeParse({ contentType: 'offer', contentId: 3, status: 'resolved' }).success).toBe(true);
    expect(resolveReportsSchema.safeParse({ contentType: 'review', contentId: 1, status: 'dismissed' }).success).toBe(true);
  });
  it('odrzuca zły status / typ', () => {
    expect(resolveReportsSchema.safeParse({ contentType: 'offer', contentId: 3, status: 'open' }).success).toBe(false);
    expect(resolveReportsSchema.safeParse({ contentType: 'x', contentId: 3, status: 'resolved' }).success).toBe(false);
  });
});
