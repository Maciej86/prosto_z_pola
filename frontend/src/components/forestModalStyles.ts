import type { CSSProperties } from 'react';

/**
 * Wspólny, brandowany nagłówek modali w całej aplikacji: leśny gradient,
 * miodowy serifowy tytuł i kremowy krzyżyk. Modale dokładają własne style
 * `content`/`body` przez spread: `styles={{ ...forestModalHeaderStyles, content: {…} }}`.
 */
export const forestModalHeaderStyles: Record<'header' | 'title' | 'close', CSSProperties> = {
  header: {
    flexShrink: 0, // nie kurczy się, gdy modal ma kolumnowy content z przewijaną listą
    background:
      'radial-gradient(420px 200px at 86% -30%, rgba(224,162,25,0.32), transparent 70%), ' +
      'radial-gradient(360px 220px at 12% 120%, rgba(111,140,90,0.4), transparent 70%), ' +
      '#21402c',
    padding: '18px 22px',
    marginBottom: 10, // odstęp pod zielonym nagłówkiem przed treścią modala
  },
  title: {
    fontFamily: "'Fraunces', Georgia, serif",
    fontWeight: 600,
    fontSize: '1.25rem',
    color: '#e0a219',
  },
  close: { color: '#fbf8f0' },
};
