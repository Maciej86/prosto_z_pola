import sanitizeHtml from 'sanitize-html';

/**
 * Czyści HTML opisu oferty do BIAŁEJ LISTY tagów formatowania z edytora
 * (pogrubienie, kursywa, listy, akapity). Wszystko inne — linki, obrazki,
 * `<script>`, atrybuty zdarzeń, style — jest usuwane. Opis jest publiczny,
 * więc to nasza główna ochrona przed XSS. Wynik jest też przycięty (trim).
 */
export const sanitizeDescription = (raw: string): string =>
  sanitizeHtml(raw, {
    allowedTags: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li'],
    allowedAttributes: {}, // żadnych atrybutów (w tym href, src, on*)
    disallowedTagsMode: 'discard',
  }).trim();
