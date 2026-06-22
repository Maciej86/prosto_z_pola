import { describe, it, expect } from 'vitest';
import { homePathForRole } from '../homePath';

describe('homePathForRole', () => {
  it('admin → /admin', () => expect(homePathForRole('admin')).toBe('/admin'));
  it('farmer → /konto', () => expect(homePathForRole('farmer')).toBe('/konto'));
  it('customer → /konto', () => expect(homePathForRole('customer')).toBe('/konto'));
  it('null → /konto', () => expect(homePathForRole(null)).toBe('/konto'));
});
