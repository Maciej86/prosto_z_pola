import { describe, it, expect } from 'vitest';
import { createReportSchema } from '../schemas';

describe('createReportSchema', () => {
  it('akceptuje poprawne zgłoszenie', () => {
    expect(createReportSchema.safeParse({ contentType: 'offer', contentId: 5, reason: 'spam' }).success).toBe(true);
    expect(createReportSchema.safeParse({ contentType: 'review', contentId: 9, reason: 'other', comment: 'x' }).success).toBe(true);
  });
  it('odrzuca zły typ treści / powód', () => {
    expect(createReportSchema.safeParse({ contentType: 'user', contentId: 1, reason: 'spam' }).success).toBe(false);
    expect(createReportSchema.safeParse({ contentType: 'offer', contentId: 1, reason: 'nope' }).success).toBe(false);
  });
  it('odrzuca contentId niedodatnie i za długi komentarz', () => {
    expect(createReportSchema.safeParse({ contentType: 'offer', contentId: 0, reason: 'spam' }).success).toBe(false);
    expect(createReportSchema.safeParse({ contentType: 'offer', contentId: 1, reason: 'spam', comment: 'a'.repeat(501) }).success).toBe(false);
  });
});
