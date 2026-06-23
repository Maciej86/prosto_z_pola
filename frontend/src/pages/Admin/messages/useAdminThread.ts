import { useCallback } from 'react';
import { listAdminThreadMessages, sendAdminMessage } from '../../../api/adminMessages';
import { useChatThread } from '../../../components/chat/useChatThread';

/** Wątek administracji w panelu admina — wspólna logika `useChatThread` + API admin-side. */
export const useAdminThread = (userId: number) => {
  const fetchMessages = useCallback(() => listAdminThreadMessages(userId), [userId]);
  const sendMessage = useCallback((body: string) => sendAdminMessage(userId, body), [userId]);
  return useChatThread(fetchMessages, sendMessage);
};
