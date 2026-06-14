export type AddressPartKey =
  | 'locality'
  | 'commune'
  | 'county'
  | 'voivodeship'
  | 'postcode'
  | 'country'
  | 'other';

export interface AddressPart {
  key: AddressPartKey;
  value: string;
}

const POSTCODE = /^\d{2}-\d{3}$/;

/**
 * Rozbija adres z Nominatim (przecinkowy `display_name`, np. „Boruja Kościelna, gmina Nowy
 * Tomyśl, powiat nowotomyski, województwo wielkopolskie, 64-306, Polska") na etykietowane
 * części. Heurystyka pod polskie adresy: redundantne prefiksy (gmina/powiat/województwo)
 * obcinamy z wartości. Pierwszy nierozpoznany segment to miejscowość; kolejne → `other`.
 */
export const parsePolishAddress = (address: string): AddressPart[] => {
  const segments = address.split(',').map((s) => s.trim()).filter(Boolean);
  const parts: AddressPart[] = [];
  let localitySet = false;

  for (const seg of segments) {
    const lower = seg.toLowerCase();
    if (POSTCODE.test(seg)) {
      parts.push({ key: 'postcode', value: seg });
    } else if (lower.startsWith('województwo ')) {
      parts.push({ key: 'voivodeship', value: seg.slice('województwo '.length) });
    } else if (lower.startsWith('powiat ')) {
      parts.push({ key: 'county', value: seg.slice('powiat '.length) });
    } else if (lower.startsWith('gmina ')) {
      parts.push({ key: 'commune', value: seg.slice('gmina '.length) });
    } else if (lower === 'polska') {
      parts.push({ key: 'country', value: seg });
    } else if (!localitySet) {
      parts.push({ key: 'locality', value: seg });
      localitySet = true;
    } else {
      parts.push({ key: 'other', value: seg });
    }
  }
  return parts;
};
