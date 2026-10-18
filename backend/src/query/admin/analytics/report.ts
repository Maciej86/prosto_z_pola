import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool.js';
import { buildDateRange, toStatsPeriod, type StatsPeriod } from '../stats/trends.js';

// Raport analityki dla panelu admina. „Odwiedzający” = unikalny skrót w obrębie JEDNEGO dnia
// (sól rotuje codziennie — patrz db/schema.sql). Dlatego sumy za okres liczymy jako
// „odwiedziny” (pary dzień+skrót), a nie unikalne osoby — tych z założenia nie da się policzyć.

export interface AnalyticsDailyPoint { date: string; views: number; visitors: number }
export interface AnalyticsEventRow { event: string; count: number; visits: number }
export interface AnalyticsPathRow { path: string; views: number; visits: number }
export interface AnalyticsCampaignRow {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  visits: number;
  ctaVisits: number;
  registrations: number;
}
export interface AnalyticsCountRow { key: string; visits: number }
export interface AnalyticsFunnel { landing: number; cta: number; registration: number }

export interface AdminAnalyticsReport {
  days: StatsPeriod;
  totals: { events: number; views: number; visits: number };
  daily: AnalyticsDailyPoint[];
  events: AnalyticsEventRow[];
  paths: AnalyticsPathRow[];
  campaigns: AnalyticsCampaignRow[];
  referrers: AnalyticsCountRow[];
  devices: AnalyticsCountRow[];
  funnel: AnalyticsFunnel;
}

interface TodayRow extends RowDataPacket { d: string }
interface DailyRow extends RowDataPacket { d: string; views: number; visitors: number; events: number }
interface EventRow extends RowDataPacket { event: string; c: number; v: number }
interface PathRow extends RowDataPacket { path: string; views: number; v: number }
interface CampaignRow extends RowDataPacket {
  s: string | null; m: string | null; c: string | null; v: number; cta: number; regs: number;
}
interface CountRow extends RowDataPacket { k: string; v: number }
interface FunnelRow extends RowDataPacket { s1: number | null; s2: number | null; s3: number | null }

/** Raport za ostatnie 7/30/90 dni (dziś włącznie, wg zegara MySQL — jak statystyki). */
export const getAnalyticsReport = async (days: StatsPeriod): Promise<AdminAnalyticsReport> => {
  // Obrona-w-głąb: liczba trafia do interpolowanego SQL — tylko wartości ze zbioru {7,30,90}.
  const safeDays = toStatsPeriod(days);
  const window = `created_at >= (CURDATE() - INTERVAL ${safeDays - 1} DAY)`;
  const dayExpr = `DATE_FORMAT(created_at, '%Y-%m-%d')`;
  // „Odwiedziny” = para (dzień, skrót odwiedzającego).
  const visitExpr = `CONCAT(${dayExpr}, '|', visitor_hash)`;

  const [[[{ d: today }]], [daily], [events], [paths], [campaigns], [referrers], [devices], [[funnel]]] =
    await Promise.all([
      pool.query<TodayRow[]>(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS d`),
      pool.query<DailyRow[]>(
        `SELECT ${dayExpr} AS d, SUM(event = 'lp_view') AS views,
                COUNT(DISTINCT visitor_hash) AS visitors, COUNT(*) AS events
         FROM analytics_events WHERE ${window} GROUP BY d`,
      ),
      pool.query<EventRow[]>(
        `SELECT event, COUNT(*) AS c, COUNT(DISTINCT ${visitExpr}) AS v
         FROM analytics_events WHERE ${window} GROUP BY event ORDER BY c DESC`,
      ),
      pool.query<PathRow[]>(
        `SELECT path, COUNT(*) AS views, COUNT(DISTINCT ${visitExpr}) AS v
         FROM analytics_events WHERE ${window} AND event = 'lp_view'
         GROUP BY path ORDER BY views DESC LIMIT 20`,
      ),
      // Kampanie: odwiedziny z UTM + czy TA SAMA odwiedzina (dzień+skrót) kliknęła CTA albo
      // założyła konto. Rejestracja dzieje się na innej stronie (już bez UTM w adresie),
      // dlatego łączymy po odwiedzinie, a nie po wierszu zdarzenia.
      pool.query<CampaignRow[]>(
        `WITH tagged AS (
           SELECT DISTINCT ${visitExpr} AS visit, utm_source, utm_medium, utm_campaign
           FROM analytics_events
           WHERE ${window} AND (utm_source IS NOT NULL OR utm_medium IS NOT NULL OR utm_campaign IS NOT NULL)
         ),
         acts AS (
           SELECT ${visitExpr} AS visit,
                  MAX(event = 'lp_cta_click') AS cta,
                  MAX(event = 'register_complete') AS reg
           FROM analytics_events
           WHERE ${window} AND event IN ('lp_cta_click', 'register_complete')
           GROUP BY visit
         )
         SELECT t.utm_source AS s, t.utm_medium AS m, t.utm_campaign AS c,
                COUNT(*) AS v,
                COALESCE(SUM(a.cta), 0) AS cta,
                COALESCE(SUM(a.reg), 0) AS regs
         FROM tagged t LEFT JOIN acts a ON a.visit = t.visit
         GROUP BY t.utm_source, t.utm_medium, t.utm_campaign
         ORDER BY v DESC LIMIT 30`,
      ),
      pool.query<CountRow[]>(
        `SELECT referrer_host AS k, COUNT(DISTINCT ${visitExpr}) AS v
         FROM analytics_events WHERE ${window} AND referrer_host IS NOT NULL
         GROUP BY referrer_host ORDER BY v DESC LIMIT 15`,
      ),
      pool.query<CountRow[]>(
        `SELECT device AS k, COUNT(DISTINCT ${visitExpr}) AS v
         FROM analytics_events WHERE ${window} GROUP BY device ORDER BY v DESC`,
      ),
      // Lejek na poziomie odwiedzin: landing → klik w CTA → rejestracja (w tej samej odwiedzinie).
      pool.query<FunnelRow[]>(
        `SELECT SUM(v > 0) AS s1, SUM(v > 0 AND c > 0) AS s2, SUM(v > 0 AND r > 0) AS s3
         FROM (
           SELECT ${visitExpr} AS visit,
                  SUM(event = 'lp_view') AS v,
                  SUM(event = 'lp_cta_click') AS c,
                  SUM(event = 'register_complete') AS r
           FROM analytics_events WHERE ${window}
           GROUP BY visit
         ) x`,
      ),
    ]);

  const byDate = new Map(daily.map((r) => [String(r.d), r]));
  const range = buildDateRange(safeDays, today);
  const dailyPoints = range.map((date) => {
    const row = byDate.get(date);
    return { date, views: Number(row?.views ?? 0), visitors: Number(row?.visitors ?? 0) };
  });

  return {
    days: safeDays,
    totals: {
      events: daily.reduce((n, r) => n + Number(r.events), 0),
      views: daily.reduce((n, r) => n + Number(r.views), 0),
      // Suma dziennych unikalnych = liczba odwiedzin w okresie.
      visits: daily.reduce((n, r) => n + Number(r.visitors), 0),
    },
    daily: dailyPoints,
    events: events.map((r) => ({ event: r.event, count: Number(r.c), visits: Number(r.v) })),
    paths: paths.map((r) => ({ path: r.path, views: Number(r.views), visits: Number(r.v) })),
    campaigns: campaigns.map((r) => ({
      source: r.s,
      medium: r.m,
      campaign: r.c,
      visits: Number(r.v),
      ctaVisits: Number(r.cta),
      registrations: Number(r.regs),
    })),
    referrers: referrers.map((r) => ({ key: r.k, visits: Number(r.v) })),
    devices: devices.map((r) => ({ key: r.k, visits: Number(r.v) })),
    funnel: {
      landing: Number(funnel?.s1 ?? 0),
      cta: Number(funnel?.s2 ?? 0),
      registration: Number(funnel?.s3 ?? 0),
    },
  };
};
