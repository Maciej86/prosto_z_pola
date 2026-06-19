import { describe, expect, it } from 'vitest';
import { mapPreviewRow } from '../event_attendance';

describe('mapPreviewRow', () => {
  it('zalogowany uczestnik → realne dane', () => {
    expect(mapPreviewRow({ displayName: 'Ala', avatarUrl: '/upload/3/a.webp' }))
      .toEqual({ displayName: 'Ala', avatarUrl: '/upload/3/a.webp' });
  });
  it('anonim (user_id NULL) → null-e (front renderuje emoji)', () => {
    expect(mapPreviewRow({ displayName: null, avatarUrl: null }))
      .toEqual({ displayName: null, avatarUrl: null });
  });
});
