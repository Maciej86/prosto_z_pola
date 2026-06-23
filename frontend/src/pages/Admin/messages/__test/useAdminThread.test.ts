import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { listAdminThreadMessages, sendAdminMessage } = vi.hoisted(() => ({
  listAdminThreadMessages: vi.fn(), sendAdminMessage: vi.fn(),
}));
vi.mock('../../../../api/adminMessages', () => ({ listAdminThreadMessages, sendAdminMessage }));

import { useAdminThread } from '../useAdminThread';

describe('useAdminThread', () => {
  beforeEach(() => {
    listAdminThreadMessages.mockReset(); sendAdminMessage.mockReset();
    listAdminThreadMessages.mockResolvedValue({ items: [{ id: 1, fromAdmin: true, senderAdminName: 'Ola', body: 'hej', createdAt: '2026-06-23T10:00:00Z' }], nextCursor: null });
    sendAdminMessage.mockResolvedValue({ conversationId: 1, messageId: 2 });
  });
  it('ładuje wiadomości i wysyła', async () => {
    const { result } = renderHook(() => useAdminThread(5));
    await waitFor(() => expect(result.current.messages.length).toBe(1));
    await act(async () => { await result.current.send('nowa'); });
    expect(sendAdminMessage).toHaveBeenCalledWith(5, 'nowa');
  });
});
