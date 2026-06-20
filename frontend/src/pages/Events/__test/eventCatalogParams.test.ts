import { describe, expect, it } from 'vitest';
import {
  parseEventSearchParams,
  buildEventsQuery,
  isDefaultStatuses,
  type AppliedEventFilters,
} from '../eventCatalogParams';
import { fromAppliedEvents, hasAnyEventFilter } from '../eventFilterDraft';

const sp = (s: string) => new URLSearchParams(s);

describe('parseEventSearchParams', () => {
  it('puste → domyślne statusy, brak punktu/dat', () => {
    const f = parseEventSearchParams(sp(''));
    expect(f.statuses).toEqual(['ongoing', 'upcoming']);
    expect(f.point).toBeNull();
    expect(f.km).toBeNull();
    expect(f.from).toBe('');
    expect(f.to).toBe('');
    expect(f.q).toBe('');
  });

  it('status z URL, km tylko z punktem', () => {
    expect(parseEventSearchParams(sp('status=ended')).statuses).toEqual(['ended']);
    expect(parseEventSearchParams(sp('km=25')).km).toBeNull();
    expect(parseEventSearchParams(sp('lat=52.4&lng=16.9&km=25')).km).toBe(25);
  });

  it('zła data odrzucona', () => {
    expect(parseEventSearchParams(sp('from=2026-07-01&to=zzz')).from).toBe('2026-07-01');
    expect(parseEventSearchParams(sp('from=2026-07-01&to=zzz')).to).toBe('');
  });
});

describe('buildEventsQuery', () => {
  const base: AppliedEventFilters = {
    q: '',
    statuses: ['ongoing', 'upcoming'],
    point: null,
    loc: '',
    km: null,
    from: '',
    to: '',
  };

  it('domyślne statusy → pomijane w query', () => {
    expect(buildEventsQuery(base)).toBe('');
  });

  it('niedomyślne statusy + data + cursor', () => {
    const q = buildEventsQuery({ ...base, statuses: ['ended'], from: '2026-07-01' }, 'CUR');
    expect(q).toContain('status=ended');
    expect(q).toContain('from=2026-07-01');
    expect(q).toContain('cursor=CUR');
  });

  it('punkt → lat/lng; km tylko gdy ustawione', () => {
    const q = buildEventsQuery({ ...base, point: { lat: 52.4, lng: 16.9 }, km: 25 });
    expect(q).toContain('lat=52.4');
    expect(q).toContain('km=25');
  });
});

describe('isDefaultStatuses / hasAnyEventFilter', () => {
  it('domyślne = dwa statusy (kolejność bez znaczenia)', () => {
    expect(isDefaultStatuses(['upcoming', 'ongoing'])).toBe(true);
    expect(isDefaultStatuses(['ended'])).toBe(false);
  });

  it('aktywność bufora: niedomyślny status / km / data', () => {
    const def = fromAppliedEvents({
      q: '',
      statuses: ['ongoing', 'upcoming'],
      point: null,
      loc: '',
      km: null,
      from: '',
      to: '',
    });
    expect(hasAnyEventFilter(def)).toBe(false);
    expect(hasAnyEventFilter({ ...def, km: 25 })).toBe(true);
    expect(hasAnyEventFilter({ ...def, from: '2026-07-01' })).toBe(true);
    expect(hasAnyEventFilter({ ...def, statuses: ['ended'] })).toBe(true);
  });
});
