import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { listAdminConversations } = vi.hoisted(() => ({
  listAdminConversations: vi.fn(),
}));
vi.mock('../../../../api/adminMessages', () => ({
  listAdminConversations,
  listAdminThreadMessages: vi.fn(),
  sendAdminMessage: vi.fn(),
}));

import { useAdminConversations } from '../useAdminConversations';

describe('useAdminConversations', () => {
  beforeEach(() => {
    listAdminConversations.mockReset();
    listAdminConversations.mockResolvedValue({
      items: [
        { userId: 5, userDisplayName: 'Klient', userRole: 'customer', lastBody: 'hej', lastFromAdmin: true, lastSenderAdminName: 'Ola', lastMessageAt: '2026-06-23T10:00:00Z', unreadCount: 0 },
      ],
      nextCursor: null,
    });
  });

  it('ładuje wątki na starcie', async () => {
    const { result } = renderHook(() => useAdminConversations());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    expect(listAdminConversations).toHaveBeenCalled();
  });
});
