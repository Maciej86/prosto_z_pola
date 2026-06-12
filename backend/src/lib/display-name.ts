/**
 * Normalizacja nazwy wyświetlanej (`display_name`) na potrzeby UNIKALNOŚCI —
 * żeby nie dało się podszyć pod kogoś drobną zmianą zapisu.
 *
 * Reguła (świadomie):
 *  - sprowadzamy do małych liter (── „Tester" = „tester"),
 *  - usuwamy wszystko poza literami i cyframi: spacje, `_`, `-`, `.`, interpunkcję
 *    (── „Te ster" = „T-ester" = „Tester_" = „tester”).
 *
 * NIE usuwamy:
 *  - polskich diakrytyków → „Paweł" ≠ „Pawel" (to realnie różne nicki),
 *  - cyfr → „jan2024" ≠ „jan" (cyfra to legalna, widoczna część nicku).
 *
 * `\p{L}` = dowolna litera Unicode (w tym ą, ł, ż…), `\p{N}` = dowolna cyfra.
 * Wynik trafia do kolumny `display_name_normalized` (UNIQUE) — to ona pilnuje
 * unikalności na poziomie bazy.
 */
export const normalizeDisplayName = (raw: string): string =>
  raw.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
