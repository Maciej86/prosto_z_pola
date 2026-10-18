import { buildCatalogHref } from '../catalogLink';
import { SEASON_ITEMS, pickForMonth, isInSeason } from '../seasons';
import { computeYield, parseAmount, MAX_KG } from '../yield';
import { parseSegment } from '../segment';

describe('buildCatalogHref', () => {
  it('bez parametrów prowadzi na sam katalog', () => {
    expect(buildCatalogHref()).toBe('/');
  });

  it('punkt dostaje domyślny promień 25 km i etykietę miejscowości', () => {
    const href = buildCatalogHref({ lat: 52.31, lng: 16.13, loc: 'Nowy Tomyśl' });
    const sp = new URLSearchParams(href.slice(2));
    expect(sp.get('lat')).toBe('52.31');
    expect(sp.get('lng')).toBe('16.13');
    expect(sp.get('loc')).toBe('Nowy Tomyśl');
    expect(sp.get('km')).toBe('25');
  });

  it('bez punktu nie ustawia promienia ani etykiety', () => {
    const sp = new URLSearchParams(buildCatalogHref({ loc: 'Poznań', km: 50 }).slice(2));
    expect(sp.has('km')).toBe(false);
    expect(sp.has('loc')).toBe(false);
  });

  it('samozbiór i fraza trafiają do parametrów katalogu', () => {
    const sp = new URLSearchParams(buildCatalogHref({ q: 'truskawki', selfHarvest: true }).slice(2));
    expect(sp.get('q')).toBe('truskawki');
    expect(sp.get('pickup')).toBe('self');
  });
});

describe('sezony', () => {
  it('w październiku wybiera produkt o najkrótszym oknie (dynie)', () => {
    expect(pickForMonth(SEASON_ITEMS, 10).key).toBe('dynie');
  });

  it('w czerwcu wybiera truskawki', () => {
    expect(pickForMonth(SEASON_ITEMS, 6).key).toBe('truskawki');
  });

  it('zimą zostają produkty całoroczne', () => {
    const pick = pickForMonth(SEASON_ITEMS, 1);
    expect(['miod', 'sloiki']).toContain(pick.key);
    expect(isInSeason(pick, 1)).toBe(true);
  });
});

describe('kalkulator skupu', () => {
  it('liczy sumy i różnicę w pełnych złotych', () => {
    expect(computeYield(1000, 2.5, 0.55)).toEqual({ buyTotal: 550, ownTotal: 2500, difference: 1950 });
  });

  it('akceptuje przecinek i spacje, odrzuca śmieci i liczby ujemne', () => {
    expect(parseAmount('1 000', MAX_KG)).toBe(1000);
    expect(parseAmount('2,5', 1000)).toBe(2.5);
    expect(parseAmount('abc', 1000)).toBe(0);
    expect(parseAmount('-5', 1000)).toBe(0);
  });

  it('przycina do maksimum', () => {
    expect(parseAmount('999999999', MAX_KG)).toBe(MAX_KG);
  });
});

describe('parseSegment', () => {
  it('rozpoznaje znane grupy', () => {
    expect(parseSegment('ogrodek')).toBe('ogrodek');
    expect(parseSegment('wytworca')).toBe('wytworca');
  });

  it('nieznana lub pusta wartość daje grupę domyślną', () => {
    expect(parseSegment(null)).toBe('gospodarstwo');
    expect(parseSegment('cokolwiek')).toBe('gospodarstwo');
  });
});
