import { describe, it, expect, afterEach } from 'vitest';
import { getStatsSummary } from '../summary';
import { pool } from '../../../../db/pool';

const MARK = 'stats-summary@test.local';

const cleanup = async (): Promise<void> => {
  // Usuwamy w kolejności zależności FK (reviews/reservations/offers/events → users).
  await pool.execute(`DELETE FROM reports WHERE comment = '${MARK}'`);
  await pool.execute(`DELETE r FROM reviews r JOIN users u ON u.id IN (r.farmer_id, r.author_id) WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE res FROM reservations res JOIN users u ON u.id = res.customer_id WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE o FROM offers o JOIN users u ON u.id = o.seller_id WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE e FROM events e JOIN users u ON u.id = e.organizer_id WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%${MARK}'`);
};

let seq = 0;

/** Wstawia otwarte zgłoszenie danej treści (content_id bez FK — nie musi istnieć). Tag przez comment=MARK. */
const addReport = async (contentType: string, contentId: number): Promise<void> => {
  await pool.execute(
    `INSERT INTO reports (reporter_id, content_type, content_id, reason, comment, status)
     VALUES (NULL, ?, ?, 'spam', ?, 'open')`,
    [contentType, contentId, MARK],
  );
};

const addUser = async (role: string, blocked = false): Promise<number> => {
  seq += 1;
  // display_name_normalized jest NOT NULL i UNIQUE w schemacie — brief tego nie uwzględniał,
  // więc generujemy unikalną wartość na wiersz (wzorem innych testów, np. count_open_report_groups).
  const tag = `t${seq}${Date.now()}`;
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, blocked_at)
     VALUES (?, 'x', ?, ?, ?, ?)`,
    [`${role}-${blocked}-${seq}-${MARK}`, role, tag, tag, blocked ? new Date() : null],
  );
  return (r as { insertId: number }).insertId;
};

describe('getStatsSummary', () => {
  afterEach(cleanup);

  it('liczy użytkowników wg roli i zablokowanych', async () => {
    const before = await getStatsSummary();
    await addUser('farmer');
    await addUser('customer');
    await addUser('customer', true);
    const after = await getStatsSummary();
    expect(after.users.farmer).toBe(before.users.farmer + 1);
    expect(after.users.customer).toBe(before.users.customer + 2);
    expect(after.users.blocked).toBe(before.users.blocked + 1);
  });

  it('zwraca pełny komplet kluczy statusów ofert (zera dla brakujących)', async () => {
    const s = await getStatsSummary();
    expect(Object.keys(s.offers).sort()).toEqual(
      ['active', 'archived', 'draft', 'finished', 'scheduled'],
    );
    for (const v of Object.values(s.offers)) expect(typeof v).toBe('number');
  });

  it('otwarte zgłoszenia liczy jako GRUPY treści (content_type, content_id), nie surowe wiersze', async () => {
    const before = await getStatsSummary();
    const cid = 900_000_000 + (seq += 1); // treść nieistniejąca — bez FK, wystarcza do policzenia grup
    await addReport('offer', cid);         // dwa zgłoszenia tej samej treści…
    await addReport('offer', cid);         // …to wciąż 1 grupa
    await addReport('review', cid);        // inna treść (inny content_type) = 2. grupa
    const after = await getStatsSummary();
    expect(after.reports.open).toBe(before.reports.open + 2);
  });
});
