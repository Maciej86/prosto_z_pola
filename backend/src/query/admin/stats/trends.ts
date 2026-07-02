import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool.js';

export type StatsPeriod = 7 | 30 | 90;

/** Dozwolone okresy trendów. Jedno źródło prawdy dla trasy i dla walidacji w warstwie zapytania. */
export const STATS_PERIODS = [7, 30, 90] as const;

/** Zawęża dowolne wejście do StatsPeriod (domyślnie 30). Używa go trasa ORAZ getStatsTrends
 *  (obrona-w-głąb: liczba trafia do interpolowanego SQL, więc nie ufamy tylko typowi TS). */
export const toStatsPeriod = (raw: unknown): StatsPeriod => {
  const n = Number(raw);
  return (STATS_PERIODS as readonly number[]).includes(n) ? (n as StatsPeriod) : 30;
};
export interface TrendPoint { date: string; value: number }
export interface RegistrationTrendPoint { date: string; farmer: number; customer: number }
export interface AdminStatsTrends {
  days: StatsPeriod;
  registrations: RegistrationTrendPoint[];
  offers: TrendPoint[];
  reservations: TrendPoint[];
  events: TrendPoint[];
}

interface DayCountRow extends RowDataPacket { d: string; c: number }
interface RegRow extends RowDataPacket { d: string; role: string; c: number }
interface TodayRow extends RowDataPacket { d: string }

const DAY_MS = 86_400_000;

/**
 * Zwraca listę dat 'YYYY-MM-DD' od (anchor-(days-1)) do `anchor` włącznie, rosnąco.
 *
 * `anchorStr` to „dziś" POBRANE Z MySQL (`CURDATE()` w strefie sesji bazy), nie z zegara
 * procesu Node. Dzięki temu zakres, okno filtra i grupowanie `DATE_FORMAT` mówią o tej SAMEJ
 * strefie — nawet gdy Node i MySQL stoją w różnych strefach (np. Node w UTC, baza host-local).
 *
 * Arytmetyka na czystych dobach w UTC (`Date.UTC` + odejmowanie `DAY_MS`) jest odporna na DST:
 * UTC nie ma zmian czasu, więc nie zgubi ani nie zdubluje dnia na przełomie marca/października.
 */
export const buildDateRange = (days: number, anchorStr: string): string[] => {
  const [y, m, d] = anchorStr.split('-').map(Number);
  const anchor = Date.UTC(y, m - 1, d);
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    out.push(new Date(anchor - i * DAY_MS).toISOString().slice(0, 10));
  }
  return out;
};

/** Mapuje wiersze {d, c} na TrendPoint[] w pełnym zakresie dni (0 dla brakujących). */
const fillDaily = (range: string[], rows: DayCountRow[]): TrendPoint[] => {
  const byDate = new Map(rows.map((r) => [String(r.d), Number(r.c)]));
  return range.map((date) => ({ date, value: byDate.get(date) ?? 0 }));
};

/** Trendy dzienne (nowe rejestracje/oferty/rezerwacje/wydarzenia) w oknie N dni. */
export const getStatsTrends = async (days: StatsPeriod): Promise<AdminStatsTrends> => {
  // Obrona-w-głąb: `safeDays` trafia do interpolowanego SQL (INTERVAL), więc zawężamy w SAMEJ
  // funkcji, a nie ufamy tylko typowi TS (który znika w runtime — np. gdyby ktoś wywołał z
  // `req.query.days as StatsPeriod`). Interpolujemy WYŁĄCZNIE liczbę ze zbioru {7,30,90}.
  const safeDays = toStatsPeriod(days);
  // Okno: created_at >= (dziś - (safeDays-1)). DATE_FORMAT do 'YYYY-MM-DD' spójnie z buildDateRange.
  const window = `created_at >= (CURDATE() - INTERVAL ${safeDays - 1} DAY)`;
  const dayExpr = `DATE_FORMAT(created_at, '%Y-%m-%d')`;

  // Wszystkie zapytania są niezależne — „dziś" (do zakresu dat) też liczymy w tej samej rundzie.
  // „Dziś" bierzemy z MySQL (nie z Node), żeby zakres dat był w tej samej strefie co okno i
  // grupowanie. DATE_FORMAT zwraca czysty string 'YYYY-MM-DD' (bez konwersji mysql2 DATE→JS Date,
  // która przeinterpretowałaby dobę w strefie procesu Node).
  const [[[{ d: today }]], [regs], [offers], [reservations], [events]] = await Promise.all([
    pool.query<TodayRow[]>(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS d`),
    pool.query<RegRow[]>(
      `SELECT ${dayExpr} AS d, role, COUNT(*) AS c FROM users
       WHERE ${window} AND role IN ('farmer','customer') GROUP BY d, role`,
    ),
    pool.query<DayCountRow[]>(`SELECT ${dayExpr} AS d, COUNT(*) AS c FROM offers WHERE ${window} GROUP BY d`),
    pool.query<DayCountRow[]>(`SELECT ${dayExpr} AS d, COUNT(*) AS c FROM reservations WHERE ${window} GROUP BY d`),
    pool.query<DayCountRow[]>(`SELECT ${dayExpr} AS d, COUNT(*) AS c FROM events WHERE ${window} GROUP BY d`),
  ]);
  const range = buildDateRange(safeDays, today);

  const regFarmer = new Map(regs.filter((r) => r.role === 'farmer').map((r) => [String(r.d), Number(r.c)]));
  const regCustomer = new Map(regs.filter((r) => r.role === 'customer').map((r) => [String(r.d), Number(r.c)]));

  return {
    days: safeDays,
    registrations: range.map((date) => ({
      date,
      farmer: regFarmer.get(date) ?? 0,
      customer: regCustomer.get(date) ?? 0,
    })),
    offers: fillDaily(range, offers),
    reservations: fillDaily(range, reservations),
    events: fillDaily(range, events),
  };
};
