import { describe, it, expect } from 'vitest';
import { selfGuard, promoteGuard, blockGuard, lastAdminGuard } from '../guards';

describe('selfGuard', () => {
  it('ten sam id → błąd', () => expect(selfGuard(5, 5)).toBe('api.admin.cannotActOnSelf'));
  it('różne id → null', () => expect(selfGuard(5, 6)).toBeNull());
});

describe('promoteGuard', () => {
  it('customer → null', () => expect(promoteGuard('customer')).toBeNull());
  it('farmer → błąd', () => expect(promoteGuard('farmer')).toBe('api.admin.promoteOnlyCustomer'));
  it('admin → błąd', () => expect(promoteGuard('admin')).toBe('api.admin.promoteOnlyCustomer'));
});

describe('blockGuard', () => {
  it('admin → błąd', () => expect(blockGuard('admin')).toBe('api.admin.cannotBlockAdmin'));
  it('customer → null', () => expect(blockGuard('customer')).toBeNull());
  it('farmer → null', () => expect(blockGuard('farmer')).toBeNull());
});

describe('lastAdminGuard', () => {
  it('admin i 1 admin → błąd', () => expect(lastAdminGuard('admin', 1)).toBe('api.admin.lastAdmin'));
  it('admin i 2 adminów → null', () => expect(lastAdminGuard('admin', 2)).toBeNull());
  it('customer → null niezależnie od liczby', () => expect(lastAdminGuard('customer', 1)).toBeNull());
});
