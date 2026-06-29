import { describe, it, expect, afterEach } from 'vitest';
import { list_audit_log } from '../list_audit_log';
import { pool } from '../../../db/pool';

// --- wspólny prolog testowy ---
const insertAudit = async (
  action: string,
  entityType: string,
  userEmail: string,
  createdAt: string,
  dataAfter?: unknown,
): Promise<void> => {
  await pool.execute(
    `INSERT INTO audit_log (user_id, user_email, action, entity_type, entity_id, data_after, created_at)
     VALUES (NULL, ?, ?, ?, NULL, ?, ?)`,
    [userEmail, action, entityType, dataAfter !== undefined ? JSON.stringify(dataAfter) : null, createdAt],
  );
};

const cleanup = async (): Promise<void> => {
  await pool.execute(`DELETE FROM audit_log WHERE user_email LIKE '%@audit.local'`);
};
// --- koniec prologu ---

describe('list_audit_log', () => {
  afterEach(cleanup);

  it('filtruje po akcji', async () => {
    await insertAudit('login', 'user', 'a@audit.local', '2026-06-01 10:00:00');
    await insertAudit('broadcast', 'broadcast', 'b@audit.local', '2026-06-01 11:00:00');
    const page = await list_audit_log({ action: 'broadcast' }, null, 50);
    const ours = page.items.filter((r) => r.userEmail?.endsWith('@audit.local'));
    expect(ours.every((r) => r.action === 'broadcast')).toBe(true);
    expect(ours.some((r) => r.userEmail === 'b@audit.local')).toBe(true);
    expect(ours.some((r) => r.userEmail === 'a@audit.local')).toBe(false);
  });

  it('filtruje po typie bytu', async () => {
    await insertAudit('update', 'offer', 'c@audit.local', '2026-06-02 10:00:00');
    await insertAudit('update', 'event', 'd@audit.local', '2026-06-02 11:00:00');
    const page = await list_audit_log({ entityType: 'offer' }, null, 50);
    const ours = page.items.filter((r) => r.userEmail?.endsWith('@audit.local'));
    expect(ours.every((r) => r.entityType === 'offer')).toBe(true);
  });

  it('szuka po substringu e-maila (escapowany LIKE)', async () => {
    await insertAudit('login', 'user', 'jan.kowalski@audit.local', '2026-06-03 10:00:00');
    const page = await list_audit_log({ q: 'kowalski' }, null, 50);
    expect(page.items.some((r) => r.userEmail === 'jan.kowalski@audit.local')).toBe(true);
  });

  it('escapuje wildcard % w szukajce (traktuje go dosłownie, nie jak any)', async () => {
    await insertAudit('login', 'user', 'axb@audit.local', '2026-06-04 10:00:00');
    await insertAudit('login', 'user', 'a%b@audit.local', '2026-06-04 11:00:00');
    const page = await list_audit_log({ q: 'a%b' }, null, 50);
    const emails = page.items.map((r) => r.userEmail);
    // Literalne '%' dopasowane; gdyby escapowanie nie działało, '%' jako wildcard złapałby też 'axb'.
    expect(emails).toContain('a%b@audit.local');
    expect(emails).not.toContain('axb@audit.local');
  });

  it('filtruje po zakresie czasu', async () => {
    await insertAudit('login', 'user', 'e@audit.local', '2026-05-01 10:00:00'); // poza
    await insertAudit('login', 'user', 'f@audit.local', '2026-06-15 10:00:00'); // w zakresie
    // q: '@audit.local' izoluje od realnych wpisów dev-bazy (czerwiec 2026 ma >50 wpisów)
    const page = await list_audit_log(
      { q: '@audit.local', from: new Date('2026-06-01T00:00:00Z'), to: new Date('2026-06-30T23:59:59Z') },
      null, 50,
    );
    const emails = page.items.map((r) => r.userEmail);
    expect(emails).toContain('f@audit.local');
    expect(emails).not.toContain('e@audit.local');
  });

  it('paginuje kursorowo (najnowsze pierwsze)', async () => {
    await insertAudit('login', 'user', 'g1@audit.local', '2026-06-20 10:00:00');
    await insertAudit('login', 'user', 'g2@audit.local', '2026-06-20 11:00:00');
    await insertAudit('login', 'user', 'g3@audit.local', '2026-06-20 12:00:00');
    const p1 = await list_audit_log({ q: '@audit.local' }, null, 2);
    expect(p1.items.length).toBe(2);
    expect(p1.nextCursor).not.toBeNull();
  });

  it('zwraca dataAfter jako sparsowany JSON', async () => {
    await insertAudit('broadcast', 'broadcast', 'h@audit.local', '2026-06-21 10:00:00', { audience: 'all', subject: 'X' });
    const page = await list_audit_log({ q: 'h@audit.local' }, null, 50);
    const row = page.items.find((r) => r.userEmail === 'h@audit.local');
    expect((row?.dataAfter as { audience: string }).audience).toBe('all');
  });
});
