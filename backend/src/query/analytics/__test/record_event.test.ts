import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool';
import { get_daily_salt, record_event, resetSaltCache } from '../record_event';

const PATH = '/__test/record-event';

beforeEach(() => {
  resetSaltCache();
});

afterAll(async () => {
  await pool.execute('DELETE FROM analytics_events WHERE path = ?', [PATH]);
});

describe('get_daily_salt (tylko w pamięci)', () => {
  it('ta sama sól w obrębie dnia, nowa po zmianie dnia', async () => {
    const day = { v: '2027-05-20' };
    const today = () => Promise.resolve(day.v);
    const a = await get_daily_salt(0, today);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await get_daily_salt(120_000, today)).toBe(a); // ten sam dzień, po ponownym sprawdzeniu
    day.v = '2027-05-21';
    const b = await get_daily_salt(240_000, today);
    expect(b).not.toBe(a);
  });

  it('dzień sprawdza najwyżej raz na minutę', async () => {
    let calls = 0;
    const today = () => {
      calls += 1;
      return Promise.resolve('2027-05-20');
    };
    await get_daily_salt(0, today);
    await get_daily_salt(30_000, today);
    expect(calls).toBe(1);
  });
});

describe('record_event', () => {
  it('zapisuje zdarzenie bez danych osobowych (tylko skrót, urządzenie, host odsyłacza)', async () => {
    await record_event({
      input: { event: 'lp_cta_click', path: PATH, props: { section: 'hero' }, utmSource: 'ulotka', utmMedium: 'qr' },
      referrerHost: 'm.facebook.com',
      device: 'mobile',
      visitorHash: 'abcdef0123456789',
    });
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT event, props, utm_source, utm_medium, utm_campaign, referrer_host, device, visitor_hash FROM analytics_events WHERE path = ?',
      [PATH],
    );
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.event).toBe('lp_cta_click');
    expect(row.props).toEqual({ section: 'hero' });
    expect(row.utm_source).toBe('ulotka');
    expect(row.utm_campaign).toBeNull();
    expect(row.referrer_host).toBe('m.facebook.com');
    expect(row.device).toBe('mobile');
    expect(row.visitor_hash).toBe('abcdef0123456789');
  });
});
