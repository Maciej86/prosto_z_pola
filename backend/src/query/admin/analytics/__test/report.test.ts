import { describe, it, expect, afterAll } from 'vitest';
import { pool } from '../../../../db/pool';
import { record_event } from '../../../analytics/record_event';
import { getAnalyticsReport } from '../report';
import type { AnalyticsEventName } from '../../../../config/schemas';

const PATH = '/__test/report';
const CAMPAIGN = `test-${Date.now()}`;

const add = (event: AnalyticsEventName, visitorHash: string, utm = false, path = PATH) =>
  record_event({
    input: utm
      ? { event, path, utmSource: 'ulotka', utmMedium: 'qr', utmCampaign: CAMPAIGN }
      : { event, path },
    referrerHost: null,
    device: 'desktop',
    visitorHash,
  });

afterAll(async () => {
  await pool.execute('DELETE FROM analytics_events WHERE path IN (?, ?)', [PATH, `${PATH}/rejestracja`]);
});

describe('getAnalyticsReport', () => {
  it('liczy kampanię po odwiedzinie: CTA i rejestracja z innej strony (bez UTM) przypisane do kampanii', async () => {
    const before = await getAnalyticsReport(7);

    // Odwiedzający A: wchodzi z ulotki, klika CTA, zakłada konto na innej stronie (bez UTM w adresie).
    await add('lp_view', 'aaaaaaaaaaaaaaaa', true);
    await add('lp_cta_click', 'aaaaaaaaaaaaaaaa', true);
    await add('register_complete', 'aaaaaaaaaaaaaaaa', false, `${PATH}/rejestracja`);
    // Odwiedzający B: tylko wejście z ulotki.
    await add('lp_view', 'bbbbbbbbbbbbbbbb', true);
    // Odwiedzający C: wejście bez kampanii.
    await add('lp_view', 'cccccccccccccccc');

    const after = await getAnalyticsReport(7);
    const campaign = after.campaigns.find((c) => c.campaign === CAMPAIGN);
    expect(campaign).toEqual({
      source: 'ulotka', medium: 'qr', campaign: CAMPAIGN, visits: 2, ctaVisits: 1, registrations: 1,
    });

    expect(after.totals.views - before.totals.views).toBe(3);
    expect(after.funnel.landing - before.funnel.landing).toBe(3);
    expect(after.funnel.cta - before.funnel.cta).toBe(1);
    expect(after.funnel.registration - before.funnel.registration).toBe(1);

    const path = after.paths.find((p) => p.path === PATH);
    expect(path).toEqual({ path: PATH, views: 3, visits: 3 });
  });

  it('zwraca pełny zakres dni (zera dla dni bez ruchu)', async () => {
    const r = await getAnalyticsReport(30);
    expect(r.days).toBe(30);
    expect(r.daily).toHaveLength(30);
    for (const p of r.daily) expect(p).toEqual({ date: expect.any(String), views: expect.any(Number), visitors: expect.any(Number) });
  });
});
