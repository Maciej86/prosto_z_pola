import { describe, it, expect } from 'vitest';
import { deleteReviewsSchema } from '../schemas';

describe('deleteReviewsSchema', () => {
  it('akceptuje listę dodatnich id', () => {
    expect(deleteReviewsSchema.safeParse({ ids: [1, 2, 3] }).success).toBe(true);
  });
  it('odrzuca pustą listę', () => {
    expect(deleteReviewsSchema.safeParse({ ids: [] }).success).toBe(false);
  });
  it('odrzuca id niedodatnie / nie-liczbowe', () => {
    expect(deleteReviewsSchema.safeParse({ ids: [0] }).success).toBe(false);
    expect(deleteReviewsSchema.safeParse({ ids: ['a'] }).success).toBe(false);
  });
});
