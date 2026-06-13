import { describe, it, expect } from 'vitest';
import { sanitizeDescription } from '../sanitize-description';

describe('sanitizeDescription', () => {
  it('zachowuje dozwolone tagi formatowania', () => {
    const html = '<p>Świeże <strong>jabłka</strong> i <em>gruszki</em></p><ul><li>raz</li></ul><ol><li>dwa</li></ol>';
    expect(sanitizeDescription(html)).toBe(html);
  });

  it('usuwa <script> i jego zawartość', () => {
    expect(sanitizeDescription('<p>ok</p><script>alert(1)</script>')).toBe('<p>ok</p>');
  });

  it('usuwa linki i obrazki (spoza białej listy)', () => {
    expect(sanitizeDescription('<a href="http://zlo">klik</a>')).toBe('klik');
    expect(sanitizeDescription('<img src="x" onerror="alert(1)">')).toBe('');
  });

  it('usuwa atrybuty zdarzeń (onclick itp.)', () => {
    expect(sanitizeDescription('<p onclick="evil()">tekst</p>')).toBe('<p>tekst</p>');
  });

  it('pusty/whitespace → pusty string', () => {
    expect(sanitizeDescription('   ')).toBe('');
    expect(sanitizeDescription('')).toBe('');
  });
});
