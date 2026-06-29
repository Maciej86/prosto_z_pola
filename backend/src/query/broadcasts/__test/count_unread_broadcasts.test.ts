import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { count_unread_broadcasts } from '../count_unread_broadcasts';
import { list_broadcasts_for_user } from '../list_broadcasts_for_user';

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

describe('count_unread_broadcasts', () => {
  afterEach(cleanup);

  it('liczy nieprzeczytane dla roli; po odczycie spada do 0', async () => {
    const admin = await seedAdminId();
    const farmer = await tmpUser('farmer', '2020-01-01 00:00:00');
    await insertBroadcast('all', admin, '__bc_subj__', 'a');
    await insertBroadcast('farmers', admin, '__bc_subj__', 'b');
    await insertBroadcast('customers', admin, '__bc_subj__', 'c'); // nie dla rolnika

    expect(await count_unread_broadcasts(farmer)).toBe(2);
    await list_broadcasts_for_user(farmer, null, 50); // oznacza przeczytane
    expect(await count_unread_broadcasts(farmer)).toBe(0);
  });

  it('zablokowany user nie widzi ogłoszeń (count 0 + pusta lista)', async () => {
    const admin = await seedAdminId();
    const farmer = await tmpUser('farmer', '2020-01-01 00:00:00');
    await insertBroadcast('all', admin, '__bc_subj__', 'a');
    await pool.execute(`UPDATE users SET blocked_at = NOW() WHERE id = ?`, [farmer]);

    expect(await count_unread_broadcasts(farmer)).toBe(0);
    const page = await list_broadcasts_for_user(farmer, null, 50);
    expect(page.items).toHaveLength(0);
  });

  it('admin nie jest odbiorcą audience=all (count 0 + pusta lista)', async () => {
    const admin = await seedAdminId();
    const other = await tmpUser('admin', '2020-01-01 00:00:00');
    await insertBroadcast('all', admin, '__bc_subj__', 'a');

    expect(await count_unread_broadcasts(other)).toBe(0);
    const page = await list_broadcasts_for_user(other, null, 50);
    expect(page.items).toHaveLength(0);
  });
});
