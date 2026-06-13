import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { normalizeDisplayName } from '../../lib/display-name.js';
import { sanitizeDescription } from '../../lib/sanitize-description.js';
import { get_account, type AccountData } from './get_account.js';

interface IdRow extends RowDataPacket {
  id: number;
}

export interface UpdateProfileFields {
  displayName: string;
  farmName: string | null;
  bio: string | null;
  avatarUrl: string | null;
}

/**
 * Aktualizuje profil. Nick unikalny po `display_name_normalized` (kolizja z CUDZYM userem → błąd).
 * Bio sanityzowane. Zwraca świeże dane konta albo błąd z kluczem i18n.
 */
export const update_profile = async (
  userId: number,
  input: UpdateProfileFields,
): Promise<{ ok: true; data: AccountData } | { ok: false; messageKey: string }> => {
  const normalized = normalizeDisplayName(input.displayName);

  const [clash] = await pool.execute<IdRow[]>(
    `SELECT id FROM users WHERE display_name_normalized = :normalized AND id <> :userId LIMIT 1`,
    { normalized, userId },
  );
  if (clash[0]) return { ok: false, messageKey: 'api.account.displayNameTaken' };

  const bio = input.bio ? sanitizeDescription(input.bio) || null : null;

  try {
    await pool.execute(
      `UPDATE users
          SET display_name = :displayName,
              display_name_normalized = :normalized,
              farm_name = :farmName,
              avatar_url = :avatarUrl,
              bio = :bio
        WHERE id = :userId`,
      {
        userId,
        displayName: input.displayName,
        normalized,
        farmName: input.farmName ?? null,
        avatarUrl: input.avatarUrl ?? null,
        bio,
      },
    );
  } catch (err) {
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
      return { ok: false, messageKey: 'api.account.displayNameTaken' };
    }
    throw err;
  }

  const data = await get_account(userId);
  return data ? { ok: true, data } : { ok: false, messageKey: 'api.server.error' };
};
