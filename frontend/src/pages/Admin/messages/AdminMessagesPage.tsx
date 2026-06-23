import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChatLayout } from '../../../components/chat/ChatLayout';
import { ChatEmptyDetail } from '../../../components/chat/ChatEmptyDetail';
import type { AdminConversationSummary } from '../../../types/models';
import { useAdminConversations } from './useAdminConversations';
import { AdminConversationList } from './AdminConversationList';
import { AdminThreadView } from './AdminThreadView';

/**
 * Zakładka „Wiadomości" panelu admina — adapter na wspólny `ChatLayout` (ten sam wygląd co
 * skrzynka użytkownika). Wybór wątku trzymany w stanie (`activeUserId`), nie w routingu;
 * wejście z listy użytkowników przez `?user=ID&name=...` (akcja „Napisz wiadomość").
 *
 * Gdy wybrany użytkownik nie ma jeszcze wątku (świeże „Napisz"), nie ma go na liście — wtedy
 * dokładamy tymczasowy boks (z nazwą z adresu), żeby było widać, z kim piszemy. Po wysłaniu
 * pierwszej wiadomości lista się odświeża i tymczasowy wpis zastępuje prawdziwy wątek.
 */
export const AdminMessagesPage = () => {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const raw = params.get('user');
  const parsed = raw !== null ? Number(raw) : NaN;
  const nameFromQuery = params.get('name');
  const c = useAdminConversations();
  const [activeUserId, setActiveUserId] = useState<number | null>(
    Number.isInteger(parsed) && parsed > 0 ? parsed : null,
  );

  const fromList = c.items.find((it) => it.userId === activeUserId)?.userDisplayName ?? null;
  const activeName = fromList ?? nameFromQuery;

  // Aktywny użytkownik bez wątku na liście → tymczasowy boks (widać, z kim piszemy).
  const needsPlaceholder = activeUserId !== null && !c.items.some((it) => it.userId === activeUserId);
  const placeholderItem: AdminConversationSummary | null = needsPlaceholder
    ? {
        userId: activeUserId,
        userDisplayName: activeName,
        userRole: null,
        lastBody: null,
        lastFromAdmin: null,
        lastSenderAdminName: null,
        lastMessageAt: null,
        unreadCount: 0,
      }
    : null;
  const items = placeholderItem ? [placeholderItem, ...c.items] : c.items;

  const list = (
    <AdminConversationList
      items={items}
      activeUserId={activeUserId}
      onSelect={setActiveUserId}
      hasMore={c.hasMore}
      loadingMore={c.loadingMore}
      loadMore={c.loadMore}
    />
  );

  const detail =
    activeUserId === null ? (
      <ChatEmptyDetail text={t('admin.messages.pickConversation')} />
    ) : (
      <AdminThreadView
        key={activeUserId}
        userId={activeUserId}
        userName={activeName}
        onBack={() => setActiveUserId(null)}
        onSent={c.reload}
      />
    );

  return (
    <ChatLayout
      title={t('admin.messages.title')}
      lead={t('admin.messages.lead')}
      hasSelection={activeUserId !== null}
      loading={c.loading}
      list={list}
      detail={detail}
    />
  );
};
