import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MantineProvider } from '@mantine/core';
import { splitMentions, renderMessageBody } from '../mentions';
import type { OfferMention } from '../../../types/models';

describe('splitMentions', () => {
  it('rozbija treść na tekst i wzmianki', () => {
    const parts = splitMentions('Cześć [[offer:5]] jest super');
    expect(parts).toEqual([
      { type: 'text', value: 'Cześć ' },
      { type: 'mention', id: 5 },
      { type: 'text', value: ' jest super' },
    ]);
  });

  it('treść bez wzmianek = jeden segment tekstu', () => {
    expect(splitMentions('zwykły tekst')).toEqual([{ type: 'text', value: 'zwykły tekst' }]);
  });

  it('wzmianka na początku', () => {
    expect(splitMentions('[[offer:9]]\nhej')).toEqual([
      { type: 'mention', id: 9 },
      { type: 'text', value: '\nhej' },
    ]);
  });

  it('wiele wzmianek w jednej treści (przeplatane tekstem)', () => {
    expect(splitMentions('Mam [[offer:1]] oraz [[offer:2]] na dziś')).toEqual([
      { type: 'text', value: 'Mam ' },
      { type: 'mention', id: 1 },
      { type: 'text', value: ' oraz ' },
      { type: 'mention', id: 2 },
      { type: 'text', value: ' na dziś' },
    ]);
  });

  it('dwie wzmianki obok siebie bez tekstu pomiędzy', () => {
    expect(splitMentions('[[offer:3]][[offer:4]]')).toEqual([
      { type: 'mention', id: 3 },
      { type: 'mention', id: 4 },
    ]);
  });
});

describe('renderMessageBody', () => {
  const renderBody = (body: string, mentions: OfferMention[]) =>
    render(
      <MantineProvider>
        <MemoryRouter>{renderMessageBody(body, mentions, 'oferta niedostępna')}</MemoryRouter>
      </MantineProvider>,
    );

  it('renderuje link z tytułem oferty, gdy oferta jest w mentions', () => {
    renderBody('Zobacz [[offer:7]] teraz', [{ id: 7, title: 'Jabłka Ligol' }]);
    const link = screen.getByRole('link', { name: 'Jabłka Ligol' });
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('/oferta/7');
  });

  it('renderuje fallback [label], gdy tytuł oferty to null (oferta zniknęła)', () => {
    const { container } = renderBody('Stara [[offer:99]] oferta', [{ id: 99, title: null }]);
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.textContent).toContain('[oferta niedostępna]');
  });

  it('renderuje wiele linków dla wielu wzmianek', () => {
    renderBody('[[offer:1]] i [[offer:2]]', [
      { id: 1, title: 'Miód' },
      { id: 2, title: 'Ziemniaki' },
    ]);
    expect(screen.getByRole('link', { name: 'Miód' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ziemniaki' })).toBeTruthy();
  });
});
