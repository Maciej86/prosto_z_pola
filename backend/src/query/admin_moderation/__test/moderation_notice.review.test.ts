import { describe, it, expect } from 'vitest';
import { buildReviewHideNotice } from '../moderation_notice.js';

describe('buildReviewHideNotice', () => {
  it('zawiera nazwę rolnika', () => {
    const msg = buildReviewHideNotice('Gospodarstwo Zielona Dolina');
    expect(msg).toContain('Gospodarstwo Zielona Dolina');
    expect(msg).toContain('administracja');
  });
  it('dokleja powód w nowej linii', () => {
    const msg = buildReviewHideNotice('Gospodarstwo X', 'wulgaryzmy');
    expect(msg).toContain('\nPowód: wulgaryzmy');
  });
  it('pomija powód gdy pusty', () => {
    expect(buildReviewHideNotice('Gospodarstwo X', '   ')).not.toContain('Powód:');
  });
});
