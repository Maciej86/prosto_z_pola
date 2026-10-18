import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import '../../../../../core/i18n';
import { theme } from '../../../../../core/theme';
import { PostEditorPage } from '../PostEditorPage';
import * as api from '../../../../../api/marketing';
import type { MarketingPost } from '../../../../../types/models';

vi.mock('../../../../../api/marketing');

// jsdom nie ma document.fonts (autosize Textarea z Mantine nasłuchuje „loadingdone”).
if (!('fonts' in document)) {
  Object.defineProperty(document, 'fonts', { value: { addEventListener: () => {}, removeEventListener: () => {} } });
}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const POST: MarketingPost = {
  id: 7, title: 'Truskawki w Opalenicy', brief: 'Samozbiór od soboty.', linkPath: '/kupuj', utmCampaign: 'samozbiory-2027',
  status: 'draft', plannedFor: '2027-05-20', radarItemId: null, approvedAt: null, updatedAt: '2026-10-18T10:00:00Z',
  variants: [
    {
      channel: 'facebook_page', body: 'Eko truskawki prosto z pola.', aiModelLabel: 'Groq', groupId: null, publishedAt: null,
      publishedUrl: null, link: 'http://localhost:5175/kupuj?utm_source=facebook', issues: [{ code: 'eco', severity: 'block', match: 'Eko' }],
    },
    {
      channel: 'x', body: 'Truskawki dojrzały.', aiModelLabel: null, groupId: null, publishedAt: null,
      publishedUrl: null, link: 'http://localhost:5175/kupuj?utm_source=x', issues: [],
    },
  ],
};

describe('PostEditorPage', () => {
  it('pokazuje warianty, blokadę „eko” i nie pozwala zaakceptować', async () => {
    vi.mocked(api.getMarketingPost).mockResolvedValue(POST);
    vi.mocked(api.listMarketingGroups).mockResolvedValue([]);
    const router = createMemoryRouter([{ path: '/admin/studio/:id', element: <PostEditorPage /> }], { initialEntries: ['/admin/studio/7'] });
    render(
      <MantineProvider theme={theme}>
        <DatesProvider settings={{ locale: 'pl' }}>
          <RouterProvider router={router} />
        </DatesProvider>
      </MantineProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Truskawki w Opalenicy' })).toBeInTheDocument();
    expect(screen.getByText('Akceptacja zablokowana')).toBeInTheDocument();
    expect(screen.getByText(/zastrzeżone dla żywności z certyfikatem/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zaakceptuj' })).toBeDisabled();
    expect(screen.getByText('napisał: Groq')).toBeInTheDocument();
    expect(screen.getByText('19 / 280 znaków')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Otwórz z gotowym tekstem' })[0]).toBeDisabled(); // przed akceptacją
  });
});
