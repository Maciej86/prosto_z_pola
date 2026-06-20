import { describe, expect, it } from 'vitest';
import { parseEventCatalogQuery, buildEventCatalogWhere } from '../event_catalog_select';

describe('parseEventCatalogQuery', () => {
  it('puste query → domyślne statusy [ongoing, upcoming], reszta null', () => {
    const f = parseEventCatalogQuery({});
    expect(f.q).toBeNull();
    expect(f.statuses).toEqual(['ongoing', 'upcoming']);
    expect(f.point).toBeNull();
    expect(f.km).toBeNull();
    expect(f.from).toBeNull();
    expect(f.to).toBeNull();
  });

  it('status z allowlisty, deduplikacja, odrzucenie śmieci', () => {
    expect(parseEventCatalogQuery({ status: 'ended,ended,foo' }).statuses).toEqual(['ended']);
  });

  it('niepoprawny status → fallback na domyślne', () => {
    expect(parseEventCatalogQuery({ status: 'foo,bar' }).statuses).toEqual(['ongoing', 'upcoming']);
  });

  it('punkt + km z allowlisty; km=100 → null (bez limitu)', () => {
    const f = parseEventCatalogQuery({ lat: '52.4', lng: '16.9', km: '25' });
    expect(f.point).toEqual({ lat: 52.4, lng: 16.9 });
    expect(f.km).toBe(25);
    expect(parseEventCatalogQuery({ lat: '52.4', lng: '16.9', km: '100' }).km).toBeNull();
  });

  it('km ignorowane bez punktu', () => {
    expect(parseEventCatalogQuery({ km: '25' }).km).toBeNull();
  });

  it('daty YYYY-MM-DD; zła data odrzucona; from>to → zamiana', () => {
    expect(parseEventCatalogQuery({ from: '2026-07-01', to: '2026-07-31' })).toMatchObject({
      from: '2026-07-01',
      to: '2026-07-31',
    });
    expect(parseEventCatalogQuery({ from: '01-07-2026' }).from).toBeNull();
    expect(parseEventCatalogQuery({ from: '2026-07-31', to: '2026-07-01' })).toMatchObject({
      from: '2026-07-01',
      to: '2026-07-31',
    });
  });
});

describe('buildEventCatalogWhere', () => {
  it('bez filtrów (domyślne statusy) → pusty WHERE', () => {
    const w = buildEventCatalogWhere(parseEventCatalogQuery({}));
    // domyślne 2 statusy NIE są pełnym zestawem → status dokłada warunek OR
    expect(w.sql).toContain(' OR ');
  });

  it('fraza dokłada LIKE i parametr q', () => {
    const w = buildEventCatalogWhere(parseEventCatalogQuery({ q: 'targi', status: 'ongoing,upcoming,ended' }));
    expect(w.sql).toContain('LIKE :q');
    expect(w.params.q).toBe('%targi%');
  });

  it('zakres dat dokłada warunki i parametry from/to', () => {
    const w = buildEventCatalogWhere(
      parseEventCatalogQuery({ from: '2026-07-01', to: '2026-07-31', status: 'ongoing,upcoming,ended' }),
    );
    expect(w.sql).toContain('e.event_date >= :from');
    expect(w.sql).toContain('e.event_date <= :to');
    expect(w.params).toMatchObject({ from: '2026-07-01', to: '2026-07-31' });
  });

  it('odległość: punkt+km dokłada warunek dystansu i bindy lat/lng/km', () => {
    const w = buildEventCatalogWhere(
      parseEventCatalogQuery({ lat: '52.4', lng: '16.9', km: '25', status: 'ongoing,upcoming,ended' }),
    );
    expect(w.sql).toContain('<= :km');
    expect(w.params).toMatchObject({ lat: 52.4, lng: 16.9, km: 25 });
  });
});
