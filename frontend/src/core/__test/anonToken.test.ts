import { beforeEach, describe, expect, it } from 'vitest';
import { getAnonToken } from '../anonToken';

describe('getAnonToken', () => {
  beforeEach(() => localStorage.clear());

  it('generuje token i utrwala go w localStorage', () => {
    const t = getAnonToken();
    expect(t).toMatch(/^[0-9a-f-]{36}$/i);
    expect(localStorage.getItem('pzp.eventAttendToken')).toBe(t);
  });

  it('zwraca ten sam token przy kolejnym wywołaniu', () => {
    expect(getAnonToken()).toBe(getAnonToken());
  });
});
