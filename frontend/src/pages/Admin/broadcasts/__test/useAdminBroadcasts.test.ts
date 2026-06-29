import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAdminBroadcasts } from '../useAdminBroadcasts';

const listBroadcasts = vi.fn().mockResolvedValue({ items: [{ id: 1, audience: 'all', subject: 'A', body: 'B', createdAt: '2026-06-29T00:00:00.000Z', createdByName: 'Admin' }], nextCursor: null });
const deleteBroadcast = vi.fn().mockResolvedValue({ error: false, message: 'api.broadcasts.deleted', data: null });
vi.mock('../../../../api/broadcasts', () => ({
  listBroadcasts: (c?: string) => listBroadcasts(c),
  deleteBroadcast: (id: number) => deleteBroadcast(id),
}));
vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }));

describe('useAdminBroadcasts', () => {
  it('ładuje historię i usuwa ogłoszenie (reload po usunięciu)', async () => {
    const { result } = renderHook(() => useAdminBroadcasts());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    await act(async () => { await result.current.remove(1); });
    expect(deleteBroadcast).toHaveBeenCalledWith(1);
    await waitFor(() => expect(listBroadcasts).toHaveBeenCalledTimes(2)); // mount + reload
  });
});
