import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useAdminStats } from '../useAdminStats';
import * as api from '../../../../api/stats';

vi.mock('../../../../api/stats');

const SUMMARY = {
  users: { farmer: 1, customer: 2, admin: 1, blocked: 0 },
  offers: { draft: 0, scheduled: 0, active: 3, archived: 0, finished: 0 },
  reservations: { pending: 0, confirmed: 0, rejected: 0, cancelled: 0, fulfilled: 0 },
  events: { upcoming: 0, past: 0, hidden: 0 },
  reviews: { up: 0, down: 0, hidden: 0 },
  reports: { open: 0 },
};
const trends = (days: 7 | 30 | 90) => ({ days, registrations: [], offers: [], reservations: [], events: [] });

beforeEach(() => {
  vi.mocked(api.getAdminStatsSummary).mockReset().mockResolvedValue(SUMMARY);
  vi.mocked(api.getAdminStatsTrends).mockReset().mockImplementation((d) => Promise.resolve(trends(d)));
});

describe('useAdminStats', () => {
  it('ładuje summary i trends dla domyślnego okresu 30 przy montażu', async () => {
    const { result } = renderHook(() => useAdminStats());
    await waitFor(() => expect(result.current.summary).not.toBeNull());
    expect(result.current.summary?.users.customer).toBe(2);
    expect(result.current.period).toBe(30);
    expect(api.getAdminStatsTrends).toHaveBeenCalledWith(30);
  });

  it('zmiana okresu przeładowuje trends, ale nie summary', async () => {
    const { result } = renderHook(() => useAdminStats());
    await waitFor(() => expect(result.current.trends).not.toBeNull());
    act(() => result.current.setPeriod(7));
    await waitFor(() => expect(result.current.trends?.days).toBe(7));
    expect(api.getAdminStatsSummary).toHaveBeenCalledTimes(1);
    expect(api.getAdminStatsTrends).toHaveBeenCalledWith(7);
  });

  it('wyścig: wolniejsza starsza odpowiedź nie nadpisuje nowszego okresu (wygrywa ostatni)', async () => {
    // Ręcznie sterowane promise'y — bez fake timers, deterministycznie.
    const deferreds = new Map<number, { resolve: () => void }>();
    vi.mocked(api.getAdminStatsTrends).mockReset().mockImplementation(
      (d) =>
        new Promise((resolve) => {
          deferreds.set(d, { resolve: () => resolve(trends(d)) });
        }),
    );

    const { result } = renderHook(() => useAdminStats());
    // Domyślny okres 30 jest w locie; przełączamy 30→7→90.
    act(() => result.current.setPeriod(7));
    act(() => result.current.setPeriod(90));

    // Rozwiązujemy najpierw nowsze (90), potem starsze (7) — starsze przychodzi jako OSTATNIE.
    await act(async () => {
      deferreds.get(90)!.resolve();
    });
    await act(async () => {
      deferreds.get(7)!.resolve();
    });

    // Mimo że 7-dniowa odpowiedź rozwiązała się na końcu, stan trzyma najnowszy okres (90).
    expect(result.current.trends?.days).toBe(90);
    expect(result.current.period).toBe(90);
  });

  it('błąd summary ustawia errorSummary i kończy ładowanie, nie dotyka trendów', async () => {
    vi.mocked(api.getAdminStatsSummary).mockReset().mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useAdminStats());
    await waitFor(() => expect(result.current.errorSummary).toBe(true));
    // Loader nie kręci się w nieskończoność, a błąd summary nie zapala flagi trendów.
    expect(result.current.loadingSummary).toBe(false);
    expect(result.current.summary).toBeNull();
    await waitFor(() => expect(result.current.trends).not.toBeNull());
    expect(result.current.errorTrends).toBe(false);
  });

  it('błąd trendów ustawia errorTrends niezależnie od summary', async () => {
    vi.mocked(api.getAdminStatsTrends).mockReset().mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useAdminStats());
    await waitFor(() => expect(result.current.errorTrends).toBe(true));
    expect(result.current.loadingTrends).toBe(false);
    // Summary załadowało się normalnie — błędy są rozdzielone.
    await waitFor(() => expect(result.current.summary).not.toBeNull());
    expect(result.current.errorSummary).toBe(false);
  });
});
