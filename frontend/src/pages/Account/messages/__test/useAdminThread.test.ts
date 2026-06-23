import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { listAdminThreadForUser, replyToAdmin } = vi.hoisted(() => ({
  listAdminThreadForUser: vi.fn(), replyToAdmin: vi.fn(),
}));
vi.mock('../../../../api/messages', () => ({ listAdminThreadForUser, replyToAdmin }));

import { useAdminThread } from '../useAdminThread';

describe('useAdminThread (user)', () => {
  beforeEach(() => {
    listAdminThreadForUser.mockReset(); replyToAdmin.mockReset();
    listAdminThreadForUser.mockResolvedValue({ items: [{ id: 1, fromAdmin: true, senderAdminName: null, body: 'witaj', createdAt: '2026-06-23T10:00:00Z' }], nextCursor: null });
    replyToAdmin.mockResolvedValue({ conversationId: 1, messageId: 2 });
  });
  it('ładuje wiadomości i odpisuje', async () => {
    const { result } = renderHook(() => useAdminThread());
    await waitFor(() => expect(result.current.messages.length).toBe(1));
    await act(async () => { await result.current.send('odpowiedź'); });
    expect(replyToAdmin).toHaveBeenCalledWith('odpowiedź');
  });
});
