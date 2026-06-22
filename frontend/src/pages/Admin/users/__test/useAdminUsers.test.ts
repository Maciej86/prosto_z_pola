import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { listUsers, blockUser } = vi.hoisted(() => ({
  listUsers: vi.fn(),
  blockUser: vi.fn(),
}));
vi.mock('../../../../api/admin', () => ({
  listUsers,
  blockUser,
  unblockUser: vi.fn(),
  promoteUser: vi.fn(),
  demoteUser: vi.fn(),
  deleteUser: vi.fn(),
}));

import { useAdminUsers } from '../useAdminUsers';

describe('useAdminUsers', () => {
  beforeEach(() => {
    listUsers.mockReset();
    blockUser.mockReset();
    listUsers.mockResolvedValue({ items: [{ id: 1, role: 'customer', displayName: 'A', email: 'a@b', blockedAt: null }], nextCursor: null });
    blockUser.mockResolvedValue({ error: null });
  });

  it('ładuje listę na starcie', async () => {
    const { result } = renderHook(() => useAdminUsers());
    await waitFor(() => expect(result.current.users.length).toBe(1));
    expect(listUsers).toHaveBeenCalled();
  });

  it('block woła API i odświeża listę', async () => {
    const { result } = renderHook(() => useAdminUsers());
    await waitFor(() => expect(result.current.users.length).toBe(1));
    await act(async () => { await result.current.block(1); });
    expect(blockUser).toHaveBeenCalledWith(1);
    expect(listUsers.mock.calls.length).toBeGreaterThanOrEqual(2); // ponowne pobranie po akcji
  });
});
