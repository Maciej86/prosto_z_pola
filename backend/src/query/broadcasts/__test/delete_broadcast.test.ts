import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { delete_broadcast } from '../delete_broadcast';

let seq = 0;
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

describe('delete_broadcast', () => {
  afterEach(cleanup);

  it('usuwa ogłoszenie', async () => {
    const admin = await seedAdminId();
    const id = await insertBroadcast('all', admin);
    const env = await delete_broadcast(id, { adminId: admin, userEmail: null });
    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT COUNT(*) AS c FROM broadcasts WHERE id=?`, [id])) as [{ c: number }[], unknown];
    expect(row.c).toBe(0);
  });

  it('nieistniejące id → błąd', async () => {
    const admin = await seedAdminId();
    const env = await delete_broadcast(2_000_000_000, { adminId: admin, userEmail: null });
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.broadcasts.notFound');
  });
});
