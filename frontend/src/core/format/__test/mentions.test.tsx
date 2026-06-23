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

  it('bez autoLinkUrls: URL pozostaje zwykłym tekstem', () => {
    expect(splitMentions('Wejdź na https://prostozpola.pl/regulamin')).toEqual([
      { type: 'text', value: 'Wejdź na https://prostozpola.pl/regulamin' },
    ]);
  });

  it('autoLinkUrls: wykrywa http(s) jako segment url', () => {
    expect(splitMentions('Regulamin: https://prostozpola.pl/regulamin tutaj', true)).toEqual([
      { type: 'text', value: 'Regulamin: ' },
      { type: 'url', href: 'https://prostozpola.pl/regulamin' },
      { type: 'text', value: ' tutaj' },
    ]);
  });

  it('autoLinkUrls: schematy inne niż http(s) NIE są linkami (anty-XSS)', () => {
    expect(splitMentions('kliknij javascript:alert(1) ok', true)).toEqual([
      { type: 'text', value: 'kliknij javascript:alert(1) ok' },
    ]);
  });

  it('autoLinkUrls: URL i wzmianka oferty współistnieją', () => {
    expect(splitMentions('Zobacz [[offer:5]] i http://x.pl', true)).toEqual([
      { type: 'text', value: 'Zobacz ' },
      { type: 'mention', id: 5 },
      { type: 'text', value: ' i ' },
      { type: 'url', href: 'http://x.pl' },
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

  it('autoLinkUrls=true: URL renderuje się jako link otwierany w nowej karcie', () => {
    render(
      <MantineProvider>
        <MemoryRouter>
          {renderMessageBody('Regulamin: https://prostozpola.pl/regulamin', [], 'oferta niedostępna', true)}
        </MemoryRouter>
      </MantineProvider>,
    );
    const link = screen.getByRole('link', { name: 'https://prostozpola.pl/regulamin' });
    expect(link.getAttribute('href')).toBe('https://prostozpola.pl/regulamin');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('autoLinkUrls=false (domyślnie): URL pozostaje tekstem, brak linku', () => {
    const { container } = render(
      <MantineProvider>
        <MemoryRouter>
          {renderMessageBody('Wejdź na https://prostozpola.pl', [], 'oferta niedostępna')}
        </MemoryRouter>
      </MantineProvider>,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.textContent).toContain('https://prostozpola.pl');
  });
});
