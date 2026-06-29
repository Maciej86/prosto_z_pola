import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { list_broadcasts_for_user } from '../list_broadcasts_for_user';
import { decodeCursor } from '../../../lib/cursor';

let seq = 0;
/** Tymczasowy user; opcjonalny createdAt (string 'YYYY-MM-DD HH:MM:SS') do testów filtra rejestracji. */
const tmpUser = async (role: 'farmer' | 'customer' | 'admin', createdAt?: string): Promise<number> => {
  seq += 1;
  const tag = `bc_${role}_${seq}_${Date.now()}`;
  const cols = createdAt ? ', created_at' : '';
  const vals = createdAt ? ', ?' : '';
  const params: unknown[] = [`${tag}@bc.local`, role, tag, tag, role === 'farmer' ? `Gospodarstwo ${tag}` : null];
  if (createdAt) params.push(createdAt);
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name, email_verified_at${cols})
     VALUES (?, 'x', ?, ?, ?, ?, NOW()${vals})`,
    params,
  );
  return (r as { insertId: number }).insertId;
};
/** Wstawia broadcast; opcjonalny createdAt do sterowania kolejnością względem rejestracji usera. */
const insertBroadcast = async (
  audience: 'all' | 'farmers' | 'customers',
  createdBy: number | null,
  subject = '__bc_subj__',
  body = 'tresc',
  createdAt?: string,
): Promise<number> => {
  const cols = createdAt ? ', created_at' : '';
  const vals = createdAt ? ', ?' : '';
  const params: unknown[] = [audience, subject, body, createdBy];
  if (createdAt) params.push(createdAt);
  const [r] = await pool.execute(
    `INSERT INTO broadcasts (audience, subject, body, created_by${cols}) VALUES (?, ?, ?, ?${vals})`,
    params,
  );
  return (r as { insertId: number }).insertId;
};
const seedAdminId = async (): Promise<number> => {
  const [[u]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  if (!u) throw new Error('seed tester@ missing');
  return u.id;
};
const cleanup = async () => {
  await pool.execute(`DELETE FROM broadcasts WHERE subject='__bc_subj__'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@bc.local'`);
};

describe('list_broadcasts_for_user', () => {
  afterEach(cleanup);

  it('user widzi ogłoszenia dla swojej roli i „all", nie cudze role', async () => {
    const admin = await seedAdminId();
    const farmer = await tmpUser('farmer', '2020-01-01 00:00:00'); // rejestracja w przeszłości
    await insertBroadcast('all', admin, '__bc_subj__', 'do wszystkich');
    await insertBroadcast('farmers', admin, '__bc_subj__', 'do rolnikow');
    await insertBroadcast('customers', admin, '__bc_subj__', 'do klientow');

    const page = await list_broadcasts_for_user(farmer, null, 50);
    const bodies = page.items.map((i) => i.body);
    expect(bodies).toContain('do wszystkich');
    expect(bodies).toContain('do rolnikow');
    expect(bodies).not.toContain('do klientow');
    expect(page.items.every((i) => i.isUnread)).toBe(true); // nigdy nie czytał
  });

  it('nie pokazuje ogłoszeń sprzed rejestracji usera', async () => {
    const admin = await seedAdminId();
    await insertBroadcast('all', admin, '__bc_subj__', 'stare', '2020-01-01 00:00:00');
    const newbie = await tmpUser('customer', '2025-01-01 00:00:00'); // konto nowsze niż ogłoszenie
    const page = await list_broadcasts_for_user(newbie, null, 50);
    expect(page.items.map((i) => i.body)).not.toContain('stare');
  });

  it('pierwsza strona oznacza przeczytane (kolejny odczyt → isUnread false)', async () => {
    const admin = await seedAdminId();
    const farmer = await tmpUser('farmer', '2020-01-01 00:00:00');
    await insertBroadcast('all', admin, '__bc_subj__', 'x');
    const first = await list_broadcasts_for_user(farmer, null, 50);
    expect(first.items.find((i) => i.body === 'x')?.isUnread).toBe(true);
    const second = await list_broadcasts_for_user(farmer, null, 50);
    expect(second.items.find((i) => i.body === 'x')?.isUnread).toBe(false);
  });

  it('strona 2 (cursor !== null) nie aktualizuje announcements_read_at', async () => {
    const admin = await seedAdminId();
    const farmer = await tmpUser('farmer', '2020-01-01 00:00:00');
    // 3 ogłoszenia + limit=1 → zawsze będzie nextCursor po stronie 1
    await insertBroadcast('all', admin, '__bc_subj__', 'bc-page2-a');
    await insertBroadcast('all', admin, '__bc_subj__', 'bc-page2-b');
    await insertBroadcast('all', admin, '__bc_subj__', 'bc-page2-c');

    // Strona 1 — powinna ustawić announcements_read_at
    const p1 = await list_broadcasts_for_user(farmer, null, 1);
    expect(p1.nextCursor).toBeTruthy();

    const [[rowAfterP1]] = (await pool.query(
      `SELECT announcements_read_at FROM users WHERE id = ?`,
      [farmer],
    )) as [{ announcements_read_at: Date | null }[], unknown];
    expect(rowAfterP1.announcements_read_at).not.toBeNull();
    const readAtAfterP1 = rowAfterP1.announcements_read_at!.toISOString();

    // Strona 2 — NIE powinna zmieniać announcements_read_at
    const cursor = decodeCursor(p1.nextCursor!);
    const p2 = await list_broadcasts_for_user(farmer, cursor, 1);
    expect(p2.items.length).toBeGreaterThan(0);

    const [[rowAfterP2]] = (await pool.query(
      `SELECT announcements_read_at FROM users WHERE id = ?`,
      [farmer],
    )) as [{ announcements_read_at: Date | null }[], unknown];
    expect(rowAfterP2.announcements_read_at!.toISOString()).toBe(readAtAfterP1);
  });

  it('nieistniejący user zwraca pustą stronę bez błędu', async () => {
    const page = await list_broadcasts_for_user(2_000_000_000, null, 50);
    expect(page.items).toEqual([]);
    expect(page.nextCursor).toBeNull();
  });
});
