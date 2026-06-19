// Helpery adresu strony wydarzenia: /wydarzenia/<slug>-<id> (wzór Farmer/slug.ts).
const PL_MAP: Record<string, string> = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ż: 'z', ź: 'z',
};

export const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[ąćęłńóśżź]/g, (c) => PL_MAP[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Kanoniczny adres wydarzenia. Pusty slug → samo id. */
export const buildEventPath = (id: number, title: string | null): string => {
  const slug = title ? slugify(title) : '';
  return slug ? `/wydarzenia/${slug}-${id}` : `/wydarzenia/${id}`;
};

/** Wyciąga końcowy numer (id) z parametru trasy `<slug>-<id>` lub `<id>`. */
export const parseEventId = (slugId: string): number | null => {
  const m = slugId.match(/(\d+)$/);
  return m ? Number(m[1]) : null;
};
