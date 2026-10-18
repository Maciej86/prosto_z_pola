import { describe, it, expect, afterAll } from 'vitest';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool';
import { get_daily_salt, record_event, resetSaltCache } from '../record_event';

const PATH = '/__test/record-event';

afterAll(async () => {
  await pool.execute('DELETE FROM analytics_events WHERE path = ?', [PATH]);
});

describe('record_event', () => {
  it('sól dnia jest stała w obrębie dnia (także po wyczyszczeniu pamięci podręcznej)', async () => {
    const a = await get_daily_salt();
    resetSaltCache();
    const b = await get_daily_salt();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(b).toBe(a);
  });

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
