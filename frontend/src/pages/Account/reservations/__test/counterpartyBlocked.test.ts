import { describe, it, expect } from 'vitest';
import { isCounterpartyBlocked } from '../counterpartyBlocked';

const base = { farmerBlocked: false, customerBlocked: false } as const;

describe('isCounterpartyBlocked', () => {
  it('klient widzi zablokowanego rolnika', () => {
    expect(isCounterpartyBlocked('customer', { ...base, farmerBlocked: true })).toBe(true);
  });
  it('klient: rolnik aktywny → false', () => {
    expect(isCounterpartyBlocked('customer', { ...base, customerBlocked: true })).toBe(false);
  });
  it('rolnik widzi zablokowanego klienta', () => {
    expect(isCounterpartyBlocked('farmer', { ...base, customerBlocked: true })).toBe(true);
  });
  it('rolnik: klient aktywny → false', () => {
    expect(isCounterpartyBlocked('farmer', { ...base, farmerBlocked: true })).toBe(false);
  });
});
