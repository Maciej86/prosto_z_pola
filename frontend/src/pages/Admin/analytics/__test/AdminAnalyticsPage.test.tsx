import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { theme } from '../../../../core/theme';
import { AdminAnalyticsPage } from '../AdminAnalyticsPage';
import * as api from '../../../../api/analytics';

vi.mock('../../../../api/analytics');

// jsdom nie ma ResizeObserver (SegmentedControl i wykresy z Mantine).
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

describe('AdminAnalyticsPage', () => {
  it('pokazuje lejek, kampanię UTM i nazwy zdarzeń po polsku', async () => {
    vi.mocked(api.getAdminAnalytics).mockResolvedValue({
      days: 30,
      totals: { events: 12, views: 7, visits: 5 },
      daily: [{ date: '2026-10-18', views: 7, visitors: 5 }],
      events: [{ event: 'lp_cta_click', count: 3, visits: 2 }],
      paths: [{ path: '/sprzedawaj', views: 7, visits: 5 }],
      campaigns: [{ source: 'ulotka', medium: 'qr', campaign: 'kgw-2027', visits: 4, ctaVisits: 2, registrations: 1 }],
      referrers: [],
      devices: [{ key: 'mobile', visits: 4 }],
      funnel: { landing: 5, cta: 2, registration: 1 },
    });
    render(
      <MantineProvider theme={theme}>
        <AdminAnalyticsPage />
      </MantineProvider>,
    );
    expect(await screen.findByText('kgw-2027')).toBeInTheDocument();
    expect(screen.getByText('Lejek')).toBeInTheDocument();
    expect(screen.getByText('(40%)')).toBeInTheDocument(); // 2 z 5 wejść kliknęło CTA
    expect(screen.getAllByText('Klik w przycisk (CTA)').length).toBeGreaterThan(0);
    expect(screen.getByText('Telefon')).toBeInTheDocument();
    expect(screen.getByText('Brak danych w tym okresie.')).toBeInTheDocument(); // brak odsyłaczy
  });
});
