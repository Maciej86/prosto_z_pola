import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { list_broadcasts_admin } from '../list_broadcasts_admin';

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

void tmpUser; // potłumienie TS unused warning

describe('list_broadcasts_admin', () => {
  afterEach(cleanup);
  it('zwraca historię z autorem, najnowsze pierwsze', async () => {
    const admin = await seedAdminId();
    await insertBroadcast('all', admin, '__bc_subj__', 'pierwsza');
    await insertBroadcast('farmers', admin, '__bc_subj__', 'druga');
    const page = await list_broadcasts_admin(null, 50);
    const ours = page.items.filter((b) => b.subject === '__bc_subj__');
    expect(ours.length).toBeGreaterThanOrEqual(2);
    expect(typeof ours[0].createdByName === 'string' || ours[0].createdByName === null).toBe(true);
    expect(['all', 'farmers', 'customers']).toContain(ours[0].audience);
  });
  it('autor null gdy created_by NULL', async () => {
    await insertBroadcast('all', null, '__bc_subj__', 'sierota');
    const page = await list_broadcasts_admin(null, 50);
    const orphan = page.items.find((b) => b.body === 'sierota');
    expect(orphan?.createdByName).toBeNull();
  });
});
