import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

// Wspólne dane testowe dla testów na bazie dev. Każdy test zakłada WŁASNYCH, tymczasowych
// użytkowników i oferty (zamiast pożyczać konto tester@ i jego oferty), a potem po sobie
// sprząta — testy nie zależą od tego, co akurat jest w bazie, i nie zmieniają kont deweloperskich.
// Plik nie kończy się na .test.ts, więc Vitest go nie uruchamia.

export const FIXTURE_EMAIL_DOMAIN = 'fixture.test.local';

let seq = 0;
const uniqueTag = (): string => `${Date.now().toString(36)}${(seq += 1).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Tymczasowy użytkownik (zweryfikowany e-mail). Rolnik może dostać pinezkę (okolice Nowego Tomyśla). */
export const createTestUser = async (role: 'farmer' | 'customer', opts: { withLocation?: boolean } = {}): Promise<number> => {
  const tag = uniqueTag();
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, email_verified_at, loc_lat, loc_lng)
     VALUES (?, 'x', ?, ?, ?, NOW(), ?, ?)`,
    [
      `${role}-${tag}@${FIXTURE_EMAIL_DOMAIN}`,
      role,
      `Test${tag}`,
      `test${tag}`,
      opts.withLocation ? '52.316700' : null,
      opts.withLocation ? '16.133300' : null,
    ],
  );
  return res.insertId;
};

interface IdRow extends RowDataPacket { id: number }

/** Tymczasowa oferta rolnika w zadanym statusie (aktywna/zarchiwizowana = opublikowana teraz). */
export const createTestOffer = async (
  sellerId: number,
  status: 'draft' | 'active' | 'archived' = 'active',
): Promise<number> => {
  const [[cat]] = await pool.query<IdRow[]>('SELECT id FROM categories ORDER BY id LIMIT 1');
  const [[unit]] = await pool.query<IdRow[]>('SELECT id FROM units ORDER BY id LIMIT 1');
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO offers (seller_id, category_id, title, unit_id, pickup_crate, pickup_self_harvest, price_crate, status, published_at)
     VALUES (?, ?, '__test_fixture__', ?, 1, 0, 1.00, ?, ?)`,
    [sellerId, cat.id, unit.id, status, status === 'draft' ? null : new Date()],
  );
  return res.insertId;
};

/**
 * Usuwa tymczasowych użytkowników z ich ofertami, rozmowami (wiadomości kaskadowo)
 * i wpisami audytu ofert. Kolejność wg kluczy obcych.
 */
export const cleanupTestUsers = async (userIds: number[]): Promise<void> => {
  const ids = userIds.filter((id) => id > 0);
  if (ids.length === 0) return;
  await pool.query('DELETE FROM conversations WHERE farmer_id IN (?) OR customer_id IN (?)', [ids, ids]);
  const [offers] = await pool.query<IdRow[]>('SELECT id FROM offers WHERE seller_id IN (?)', [ids]);
  const offerIds = offers.map((o) => o.id);
  if (offerIds.length > 0) {
    await pool.query("DELETE FROM audit_log WHERE entity_type = 'offer' AND entity_id IN (?)", [offerIds]);
    await pool.query('DELETE FROM offers WHERE id IN (?)', [offerIds]);
  }
  await pool.query('DELETE FROM users WHERE id IN (?)', [ids]);
};
