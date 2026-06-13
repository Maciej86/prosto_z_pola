import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../db/pool.js', () => ({ pool: { execute: vi.fn() } }));

import { pool } from '../../../db/pool.js';
import { update_profile } from '../update_profile.js';

const mockExec = pool.execute as unknown as ReturnType<typeof vi.fn>;

describe('update_profile — unikalność nicku', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('odrzuca, gdy znormalizowany nick należy do innego usera', async () => {
    // Pierwsze execute: sprawdzenie kolizji nicku → zwraca wiersz z id = 42
    mockExec.mockResolvedValueOnce([[{ id: 42 }]]);

    const res = await update_profile(1, {
      displayName: 'Zajęty',
      farmName: null,
      bio: null,
      avatarUrl: null,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.messageKey).toBe('api.account.displayNameTaken');
    // Upewniamy się, że nie próbował UPDATE ani get_account
    expect(mockExec).toHaveBeenCalledTimes(1);
  });

  it('aktualizuje profil gdy nick wolny', async () => {
    // Sprawdzenie kolizji → brak wyników
    mockExec.mockResolvedValueOnce([[]]);
    // UPDATE users → ok
    mockExec.mockResolvedValueOnce([{ affectedRows: 1 }]);
    // get_account → SELECT
    mockExec.mockResolvedValueOnce([[{
      email: 'tester@test.local',
      display_name: 'Wolny',
      farm_name: null,
      avatar_url: null,
      bio: null,
    }]]);

    const res = await update_profile(1, {
      displayName: 'Wolny',
      farmName: null,
      bio: null,
      avatarUrl: null,
    });

    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.displayName).toBe('Wolny');
  });
});
