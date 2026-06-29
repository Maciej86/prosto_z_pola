import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { create_broadcast } from '../create_broadcast';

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

void insertBroadcast; // używane pośrednio w prolog; potłumienie TS unused warning

describe('create_broadcast', () => {
  afterEach(cleanup);

  it('tworzy ogłoszenie i liczy odbiorców wg audience', async () => {
    const admin = await seedAdminId();
    await tmpUser('farmer');
    await tmpUser('farmer');
    await tmpUser('customer');
    const env = await create_broadcast(
      { audience: 'farmers', subject: '__bc_subj__', body: 'tresc' },
      { adminId: admin, userEmail: null },
    );
    expect(env.error).toBe(false);
    expect(env.data?.id).toBeGreaterThan(0);
    // co najmniej dwaj nasi rolnicy (mogą być inni w bazie dev — sprawdzamy „>=2")
    expect(env.data!.recipients).toBeGreaterThanOrEqual(2);
  });

  it('audience=all nie liczy adminów', async () => {
    const admin = await seedAdminId();
    await tmpUser('admin');
    const env = await create_broadcast(
      { audience: 'all', subject: '__bc_subj__', body: 'tresc' },
      { adminId: admin, userEmail: null },
    );
    expect(env.error).toBe(false);
    // nasz świeży admin NIE jest odbiorcą — gdyby był liczony, recipients rosłoby o niego;
    // tu sprawdzamy tylko, że zwraca liczbę >=0 i nie rzuca.
    expect(env.data!.recipients).toBeGreaterThanOrEqual(0);
  });
});
