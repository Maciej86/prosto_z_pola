import { describe, it, expect } from 'vitest';
import { buildModerationNotice } from '../moderation_notice';

describe('buildModerationNotice', () => {
  it('ukrycie oferty bez powodu', () => {
    expect(buildModerationNotice('hide', 'offer', 'Jabłka')).toBe(
      'Twoja oferta „Jabłka" została ukryta przez administrację. Popraw treść — o przywróceniu decyduje administracja.',
    );
  });
  it('edycja z powodem dokleja linię', () => {
    expect(buildModerationNotice('edit', 'offer', 'Miód', 'literówka w cenie')).toBe(
      'Twoja oferta „Miód" została zmodyfikowana przez administrację.\nPowód: literówka w cenie',
    );
  });
  it('przywrócenie oferty', () => {
    expect(buildModerationNotice('restore', 'offer', 'Ziemniaki')).toBe(
      'Twoja oferta „Ziemniaki" została przywrócona przez administrację.',
    );
  });
  it('usunięcie oferty', () => {
    expect(buildModerationNotice('delete', 'offer', 'Gruszki')).toBe(
      'Twoja oferta „Gruszki" została usunięta przez administrację.',
    );
  });
});

describe('buildModerationNotice — wydarzenia', () => {
  it("kind='event' zawiera frazę o wydarzeniu i działa dla hide/restore/edit/delete", () => {
    for (const action of ['edit', 'hide', 'restore', 'delete'] as const) {
      const msg = buildModerationNotice(action, 'event', 'Dzień otwarty', null);
      expect(msg).toContain('wydarzenie');
      expect(msg).toContain('Dzień otwarty');
    }
  });

  it('dołącza powód, gdy podany', () => {
    const msg = buildModerationNotice('hide', 'event', 'Targ', 'Spam');
    expect(msg).toContain('Spam');
  });
});
