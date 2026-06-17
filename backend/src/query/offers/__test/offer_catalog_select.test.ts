import { describe, it, expect } from 'vitest';
import {
  parseCatalogQuery,
  clampLimit,
  buildFilterWhere,
  buildOrderBy,
  offerCursorWhere,
  nextCursorValue,
  SORT_PRICE,
  SORT_DIST,
} from '../offer_catalog_select.js';

describe('parseCatalogQuery', () => {
  it('puste query → wartości domyślne', () => {
    expect(parseCatalogQuery({})).toEqual({
      q: null,
      categorySlugs: [],
      pickupCrate: false,
      pickupSelfHarvest: false,
      point: null,
      km: null,
      sort: 'newest',
      sellerId: null,
    });
  });

  it('sort=nearest bez punktu → fallback na newest', () => {
    expect(parseCatalogQuery({ sort: 'nearest' }).sort).toBe('newest');
  });

  it('km bez punktu → ignorowane (null)', () => {
    expect(parseCatalogQuery({ km: '25' }).km).toBeNull();
  });

  it('punkt + km=25 → km 25; km=100 (bez limitu) → null', () => {
    expect(parseCatalogQuery({ lat: '50.06', lng: '19.94', km: '25' })).toMatchObject({
      point: { lat: 50.06, lng: 19.94 },
      km: 25,
    });
    expect(parseCatalogQuery({ lat: '50.06', lng: '19.94', km: '100' }).km).toBeNull();
    expect(parseCatalogQuery({ lat: '50.06', lng: '19.94', km: '999' }).km).toBeNull();
  });

  it('punkt + sort=nearest → zachowany', () => {
    expect(parseCatalogQuery({ lat: '50', lng: '19', sort: 'nearest' }).sort).toBe('nearest');
  });

  it('cat i pickup rozbijane po przecinku', () => {
    const f = parseCatalogQuery({ cat: 'owoce, warzywa', pickup: 'crate,self' });
    expect(f.categorySlugs).toEqual(['owoce', 'warzywa']);
    expect(f.pickupCrate).toBe(true);
    expect(f.pickupSelfHarvest).toBe(true);
  });

  it('lat/lng niepoprawne → brak punktu', () => {
    expect(parseCatalogQuery({ lat: 'abc', lng: '19' }).point).toBeNull();
    expect(parseCatalogQuery({ lat: '', lng: '' }).point).toBeNull();
  });

  it('q przycinane: trim + max 100 znaków', () => {
    expect(parseCatalogQuery({ q: '  jab  ' }).q).toBe('jab');
    expect(parseCatalogQuery({ q: 'x'.repeat(150) }).q).toHaveLength(100);
  });

  it('nieznany sort → newest (allowlista)', () => {
    expect(parseCatalogQuery({ sort: 'cokolwiek' }).sort).toBe('newest');
  });

  it('cat złożone z samych przecinków → pusta lista', () => {
    expect(parseCatalogQuery({ cat: ',,' }).categorySlugs).toEqual([]);
  });

  it('lat/lng = 0 (poprawne współrzędne) → punkt {0,0}', () => {
    expect(parseCatalogQuery({ lat: '0', lng: '0' }).point).toEqual({ lat: 0, lng: 0 });
  });

  it('współrzędne poza zakresem → brak punktu', () => {
    expect(parseCatalogQuery({ lat: '9999', lng: '19' }).point).toBeNull();
    expect(parseCatalogQuery({ lat: '50', lng: '999' }).point).toBeNull();
  });

  it('seller=42 → sellerId 42', () => {
    expect(parseCatalogQuery({ seller: '42' }).sellerId).toBe(42);
  });
  it('seller niepoprawny → null', () => {
    expect(parseCatalogQuery({ seller: 'abc' }).sellerId).toBeNull();
    expect(parseCatalogQuery({ seller: '0' }).sellerId).toBeNull();
    expect(parseCatalogQuery({ seller: '-5' }).sellerId).toBeNull();
  });
});

describe('clampLimit', () => {
  it('klamruje do [1,50], domyślnie 15', () => {
    expect(clampLimit(0)).toBe(15);
    expect(clampLimit(20)).toBe(20);
    expect(clampLimit(200)).toBe(50);
    expect(clampLimit(-5)).toBe(1);
  });

  it('NaN → 15, wartość ułamkowa → trunc', () => {
    expect(clampLimit(NaN)).toBe(15);
    expect(clampLimit(1.7)).toBe(1);
  });
});

const base = parseCatalogQuery({});

describe('buildFilterWhere', () => {
  it('brak filtrów → pusty SQL', () => {
    expect(buildFilterWhere(base)).toEqual({ sql: '', params: {} });
  });

  it('q → LIKE z parametrem %term%', () => {
    const r = buildFilterWhere({ ...base, q: 'jab' });
    expect(r.sql).toContain('LIKE :q');
    expect(r.params.q).toBe('%jab%');
  });

  it('kategorie → IN z ponumerowanymi parametrami (injection-safe)', () => {
    const r = buildFilterWhere({ ...base, categorySlugs: ['owoce', 'warzywa'] });
    expect(r.sql).toContain('c.slug IN (:cat0,:cat1)');
    expect(r.params).toMatchObject({ cat0: 'owoce', cat1: 'warzywa' });
  });

  it('oba odbiory → OR w grupie', () => {
    const r = buildFilterWhere({ ...base, pickupCrate: true, pickupSelfHarvest: true });
    expect(r.sql).toContain('o.pickup_crate = 1 OR o.pickup_self_harvest = 1');
  });

  it('punkt + km → warunek dystansu z :km', () => {
    const r = buildFilterWhere({ ...base, point: { lat: 50, lng: 19 }, km: 25 });
    expect(r.sql).toContain('<= :km');
    expect(r.params.km).toBe(25);
  });
});

describe('buildFilterWhere — seller', () => {
  const base = {
    q: null, categorySlugs: [], pickupCrate: false, pickupSelfHarvest: false,
    point: null, km: null, sort: 'newest' as const,
  };
  it('sellerId dokłada warunek o.seller_id', () => {
    const w = buildFilterWhere({ ...base, sellerId: 42 });
    expect(w.sql).toContain('o.seller_id = :sellerId');
    expect(w.params.sellerId).toBe(42);
  });
  it('brak sellerId → brak warunku', () => {
    const w = buildFilterWhere({ ...base, sellerId: null });
    expect(w.sql).not.toContain('seller_id');
  });
});

describe('buildOrderBy', () => {
  it('newest → po published_at malejąco', () => {
    expect(buildOrderBy('newest')).toBe('ORDER BY o.published_at DESC, o.id DESC');
  });
  it('cheapest → po cenie rosnąco', () => {
    expect(buildOrderBy('cheapest')).toBe(`ORDER BY ${SORT_PRICE} ASC, o.id ASC`);
  });
  it('nearest → po dystansie rosnąco', () => {
    expect(buildOrderBy('nearest')).toBe(`ORDER BY ${SORT_DIST} ASC, o.id ASC`);
  });
});

describe('offerCursorWhere', () => {
  it('brak kursora → pusto', () => {
    expect(offerCursorWhere('newest', null)).toEqual({ sql: '', params: {} });
  });
  it('newest → keyset po published_at malejąco (Date)', () => {
    const r = offerCursorWhere('newest', { value: '2026-06-16T07:00:00.000Z', id: 9 });
    expect(r.sql).toContain('o.published_at < :cv');
    expect(r.params.cv).toBeInstanceOf(Date);
    expect(r.params.cid).toBe(9);
  });
  it('cheapest → keyset po cenie rosnąco (liczba)', () => {
    const r = offerCursorWhere('cheapest', { value: '12.5', id: 3 });
    expect(r.sql).toContain('> :cv');
    expect(r.params.cv).toBe(12.5);
  });
  it('nearest → keyset po dystansie rosnąco (liczba) z tie-breakerem po id', () => {
    const r = offerCursorWhere('nearest', { value: '999999', id: 7 });
    expect(r.sql).toContain(`${SORT_DIST} > :cv`);
    expect(r.sql).toContain(`${SORT_DIST} = :cv AND o.id > :cid`);
    expect(r.params.cv).toBe(999999);
    expect(r.params.cid).toBe(7);
  });
});

describe('nextCursorValue', () => {
  it('newest → ISO published_at', () => {
    expect(nextCursorValue('newest', { published_at: '2026-06-16T07:00:00.000Z', sortPrice: 5, sortDist: 1 }))
      .toBe('2026-06-16T07:00:00.000Z');
  });
  it('cheapest → string sortPrice', () => {
    expect(nextCursorValue('cheapest', { published_at: null, sortPrice: 12.5, sortDist: null })).toBe('12.5');
  });
  it('nearest → string sortDist', () => {
    expect(nextCursorValue('nearest', { published_at: null, sortPrice: null, sortDist: 3.2 })).toBe('3.2');
  });
});
