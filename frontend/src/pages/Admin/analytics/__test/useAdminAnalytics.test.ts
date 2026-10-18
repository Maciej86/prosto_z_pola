import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { toFunnelSteps, useAdminAnalytics } from '../useAdminAnalytics';
import * as api from '../../../../api/analytics';
import type { AdminAnalyticsReport, StatsPeriod } from '../../../../types/models';

vi.mock('../../../../api/analytics');

const report = (days: StatsPeriod): AdminAnalyticsReport => ({
  days,
  totals: { events: 10, views: 6, visits: 4 },
  daily: [],
  events: [],
  paths: [],
  campaigns: [],
  referrers: [],
  devices: [],
  funnel: { landing: 4, cta: 2, registration: 1 },
});

beforeEach(() => {
  vi.mocked(api.getAdminAnalytics).mockReset().mockImplementation((d) => Promise.resolve(report(d)));
});

describe('toFunnelSteps', () => {
  it('liczy % od wejść na landing', () => {
    expect(toFunnelSteps({ landing: 4, cta: 2, registration: 1 })).toEqual([
      { key: 'landing', value: 4, percent: 100 },
      { key: 'cta', value: 2, percent: 50 },
      { key: 'registration', value: 1, percent: 25 },
    ]);
  });

  it('bez wejść — same zera (bez dzielenia przez 0)', () => {
    expect(toFunnelSteps({ landing: 0, cta: 0, registration: 0 }).map((s) => s.percent)).toEqual([0, 0, 0]);
  });
});

describe('useAdminAnalytics', () => {
  it('ładuje raport dla domyślnych 30 dni i przeładowuje po zmianie okresu', async () => {
    const { result } = renderHook(() => useAdminAnalytics());
    await waitFor(() => expect(result.current.report?.days).toBe(30));
    expect(result.current.funnel[1]).toEqual({ key: 'cta', value: 2, percent: 50 });

    act(() => result.current.setPeriod(7));
    await waitFor(() => expect(result.current.report?.days).toBe(7));
    expect(api.getAdminAnalytics).toHaveBeenCalledWith(7);
  });

  it('błąd API → flaga error, bez wiecznego loadera', async () => {
    vi.mocked(api.getAdminAnalytics).mockRejectedValueOnce(new Error('x'));
    const { result } = renderHook(() => useAdminAnalytics());
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.loading).toBe(false);
  });
});
