// Helpery adresu strony gospodarstwa: /gospodarstwo/<slug>-<id> (slug dekoracyjny,
// wyszukiwanie po końcowym <id>). Czyste funkcje — testowalne bez Reacta.

const PL_MAP: Record<string, string> = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ż: 'z', ź: 'z',
};

/** Nazwa → slug ASCII: polskie znaki zmapowane, lowercase, spacje/znaki → '-'. */
export const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[ąćęłńóśżź]/g, (c) => PL_MAP[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Kanoniczny adres gospodarstwa. Pusty slug → samo id. */
export const buildFarmerPath = (id: number, farmName: string | null): string => {
  const slug = farmName ? slugify(farmName) : '';
  return slug ? `/gospodarstwo/${slug}-${id}` : `/gospodarstwo/${id}`;
};

/** Wyciąga końcowy numer (id) z parametru trasy `<slug>-<id>` lub `<id>`. */
export const parseFarmerId = (slugId: string): number | null => {
  const m = slugId.match(/(\d+)$/);
  return m ? Number(m[1]) : null;
};
