import { useCallback } from 'react';
import { listAdminThreadForUser, replyToAdmin } from '../../../api/messages';
import { useChatThread } from '../../../components/chat/useChatThread';

/** Wątek administracji w skrzynce użytkownika — wspólna logika `useChatThread` + API user-side. */
export const useAdminThread = () => {
  const fetchMessages = useCallback(() => listAdminThreadForUser(), []);
  const sendMessage = useCallback((body: string) => replyToAdmin(body), []);
  return useChatThread(fetchMessages, sendMessage);
};
