import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import '../../../core/i18n';
import { theme } from '../../../core/theme';
import { HomeLanding } from '../HomeLanding';
import { BuyersLanding } from '../BuyersLanding';
import { SellersLanding } from '../SellersLanding';

// jsdom nie ma ResizeObserver (używa go SegmentedControl z Mantine) ani odtwarzania wideo.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
window.HTMLMediaElement.prototype.play = () => Promise.resolve();

// Landingi pobierają oferty i podpowiedzi miejscowości — w teście bez sieci.
vi.mock('../../../api/offers', () => ({
  getPublicOffers: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
  geocodePublic: vi.fn().mockResolvedValue([]),
}));

const renderAt = (path: string, element: ReactNode) => {
  const router = createMemoryRouter([{ path: path.split('?')[0], element }], { initialEntries: [path] });
  return render(
    <MantineProvider theme={theme}>
      <RouterProvider router={router} />
    </MantineProvider>,
  );
};

describe('landingi', () => {
  it('/o-nas: nagłówek, wyszukiwarka jak w katalogu, sezon i FAQ', () => {
    // „Co teraz dojrzewa” zależy od miesiąca — ustalamy datę (październik → dynie),
    // inaczej test zmieniałby wynik z kalendarzem. Podmieniamy tylko Date (timery bez zmian).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-15T12:00:00'));
    renderAt('/o-nas', <HomeLanding />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Świeże od sąsiada zza miedzy.');
    expect(screen.getAllByPlaceholderText(/Czego szukasz/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Dynie/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Czy muszę zakładać konto?')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('/o-nas w listopadzie: sezon dynie się skończył, domyślnie miód', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-15T12:00:00'));
    renderAt('/o-nas', <HomeLanding />);
    expect(screen.getByRole('button', { name: /Miód/ })).toHaveAttribute('aria-pressed', 'true');
    vi.useRealTimers();
  });

  it('/kupuj: nagłówek i uczciwy tekst, gdy brak ofert', async () => {
    renderAt('/kupuj', <BuyersLanding />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Nie jedź w ciemno.');
    expect(await screen.findByText(/Startujemy w Wielkopolsce/)).toBeInTheDocument();
  });

  it('/sprzedawaj?dla=ogrodek: nagłówek grupy z adresu i kalkulator', () => {
    renderAt('/sprzedawaj?dla=ogrodek', <SellersLanding />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Nic się nie zmarnuje.');
    expect(screen.getByRole('button', { name: 'Ogródek' })).toHaveAttribute('aria-pressed', 'true');
    // Przykład startowy: 1000 kg × 2,50 zł vs skup 0,60 zł/kg.
    expect(screen.getByText('Różnica: 1900 zł')).toBeInTheDocument();
  });
});
