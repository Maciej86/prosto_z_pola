import { useEffect, useState } from 'react';
import { getAdminAnalytics } from '../../../api/analytics';
import type { AdminAnalyticsReport, AnalyticsFunnel, StatsPeriod } from '../../../types/models';

/** Krok lejka z odsetkiem względem pierwszego kroku (0–100, zaokrąglone). */
export interface FunnelStep { key: keyof AnalyticsFunnel; value: number; percent: number }

/** Lejek: landing → klik w CTA → rejestracja, z % liczonym od wejść na landing. */
export const toFunnelSteps = (f: AnalyticsFunnel): FunnelStep[] => {
  const base = f.landing;
  const pct = (v: number) => (base > 0 ? Math.round((v / base) * 100) : 0);
  return [
    { key: 'landing', value: f.landing, percent: base > 0 ? 100 : 0 },
    { key: 'cta', value: f.cta, percent: pct(f.cta) },
    { key: 'registration', value: f.registration, percent: pct(f.registration) },
  ];
};

/** Logika strony analityki: raport przeładowywany przy zmianie okresu (jak statystyki). */
export const useAdminAnalytics = () => {
  const [period, setPeriod] = useState<StatsPeriod>(30);
  const [report, setReport] = useState<AdminAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Flaga `cancelled`: przy szybkim przełączaniu okresu starsza odpowiedź nie nadpisze nowszej.
  useEffect(() => {
    let cancelled = false;
    // Reset stanu przy zmianie okresu, zanim wystartuje pobieranie — celowy synchroniczny setState.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError(false);
    void (async () => {
      try {
        const data = await getAdminAnalytics(period);
        if (!cancelled) setReport(data);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [period]);

  const funnel = report ? toFunnelSteps(report.funnel) : [];

  return { period, setPeriod, report, loading, error, funnel };
};
