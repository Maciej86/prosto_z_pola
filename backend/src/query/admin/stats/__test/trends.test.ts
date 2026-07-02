import { describe, it, expect, afterEach } from 'vitest';
import { getStatsTrends, buildDateRange, toStatsPeriod } from '../trends';
import { pool } from '../../../../db/pool';

// --- Walidator okresu (bez bazy) ---
describe('toStatsPeriod', () => {
  it('przepuszcza dozwolone {7,30,90}', () => {
    expect(toStatsPeriod(7)).toBe(7);
    expect(toStatsPeriod('30')).toBe(30); // query string też
    expect(toStatsPeriod(90)).toBe(90);
  });
  it('domyślnie 30 dla wartości spoza zbioru / śmieci', () => {
    expect(toStatsPeriod(365)).toBe(30);
    expect(toStatsPeriod(0)).toBe(30);
    expect(toStatsPeriod(undefined)).toBe(30);
    expect(toStatsPeriod('foo')).toBe(30);
    expect(toStatsPeriod('7; DROP TABLE users')).toBe(30); // nie da się wstrzyknąć przez days
  });
});

const MARK = 'stats-trends@test.local';

// --- Czysta funkcja zakresu dat (deterministyczna, bez bazy) ---
describe('buildDateRange', () => {
  it('zwraca ciągły, rosnący zakres kończący się kotwicą', () => {
    expect(buildDateRange(2, '2026-01-01')).toEqual(['2025-12-31', '2026-01-01']);
    expect(buildDateRange(1, '2026-07-02')).toEqual(['2026-07-02']);
  });

  it('nie dryfuje przez zmianę czasu (DST) — arytmetyka w UTC', () => {
    // 2026-03-29 spring-forward, 2026-10-25 fall-back w Polsce: doba w strefie lokalnej ma
    // 23/25h, ale zakres liczony w UTC zawsze daje pełne, kolejne dni kalendarzowe.
    expect(buildDateRange(3, '2026-03-29')).toEqual(['2026-03-27', '2026-03-28', '2026-03-29']);
    expect(buildDateRange(3, '2026-10-25')).toEqual(['2026-10-23', '2026-10-24', '2026-10-25']);
  });
});

const cleanup = async (): Promise<void> => {
  await pool.execute(`DELETE o FROM offers o JOIN users u ON u.id = o.seller_id WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%${MARK}'`);
};

describe('getStatsTrends', () => {
  afterEach(cleanup);

  it('zwraca dokładnie tyle punktów ile dni, ostatni to dziś', async () => {
    const t = await getStatsTrends(7);
    expect(t.days).toBe(7);
    expect(t.registrations).toHaveLength(7);
    expect(t.offers).toHaveLength(7);
    expect(t.reservations).toHaveLength(7);
    expect(t.events).toHaveLength(7);
    // Daty rosnące, ostatnia = dziś (format YYYY-MM-DD).
    const dates = t.offers.map((p) => p.date);
    expect([...dates].sort()).toEqual(dates);
    // Kotwica pochodzi z zegara MySQL (CURDATE()), nie z Node — ostatni dzień MUSI się z nim zgadzać.
    const [rows] = await pool.query(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS d`);
    const mysqlToday = (rows as { d: string }[])[0].d;
    expect(dates[dates.length - 1]).toBe(mysqlToday);
  });

  it('dopełnia dni bez danych zerami', async () => {
    const t = await getStatsTrends(30);
    // Pełny zakres, a każdy punkt to nieujemna liczba całkowita (dni bez danych = 0, nie undefined/NaN).
    expect(t.offers).toHaveLength(30);
    const isCount = (n: number): boolean => Number.isInteger(n) && n >= 0;
    expect(t.offers.every((p) => isCount(p.value))).toBe(true);
    expect(t.registrations.every((p) => isCount(p.farmer) && isCount(p.customer))).toBe(true);
  });

  it('zlicza nową ofertę w oknie do serii offers', async () => {
    // display_name_normalized jest NOT NULL i UNIQUE w schemacie — brief tego nie uwzględniał,
    // więc generujemy unikalną wartość na wiersz (wzorem summary.test.ts / count_open_report_groups.test.ts).
    const tag = `t${Date.now()}`;
    const [u] = await pool.execute(
      `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized) VALUES (?, 'x', 'farmer', 'T', ?)`,
      [`f-${MARK}`, tag],
    );
    const sellerId = (u as { insertId: number }).insertId;
    // Uwaga: brief zakładał kolumnę `price`, której `offers` nie ma (schemat trzyma
    // price_crate/price_self_harvest per sposób odbioru) — dopasowano do rzeczywistego
    // schematu, wzorem innych testów wstawiających minimalną ofertę (np. admin_delete_offer.test.ts).
    await pool.execute(
      `INSERT INTO offers (seller_id, title, category_id, unit_id, status, created_at)
       VALUES (?, 'T', 1, 1, 'draft', NOW())`,
      [sellerId],
    );
    const t = await getStatsTrends(7);
    const total = t.offers.reduce((s, p) => s + p.value, 0);
    expect(total).toBeGreaterThanOrEqual(1);
  });
});
