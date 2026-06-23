import { useTranslation } from 'react-i18next';
import { Avatar, Button, Center } from '@mantine/core';
import { formatDateTime } from '../../../core/format/datetime';
import { buildPreview } from '../../../core/format/mentions';
import { ChatListItem } from '../../../components/chat/ChatListItem';
import classes from '../../../components/chat/Chat.module.css';
import type { AdminConversationSummary } from '../../../types/models';

interface Props {
  items: AdminConversationSummary[];
  activeUserId: number | null;
  onSelect: (userId: number) => void;
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
}

/** Lista wątków administracji (panel admina) — adapter danych na wspólny wygląd czatu. */
export const AdminConversationList = ({ items, activeUserId, onSelect, hasMore, loadingMore, loadMore }: Props) => {
  const { t } = useTranslation();

  if (items.length === 0) {
    return (
      <div className={classes.panel}>
        <div className={classes.empty}>
          <span>{t('admin.messages.empty')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={classes.panel}>
      <div className={classes.listScroll}>
        {items.map((c) => {
          const prefix = c.lastFromAdmin ? t('messages.list.you') : '';
          const preview = buildPreview(c.lastBody, prefix, {
            empty: t('messages.list.noMessages'),
            deleted: t('messages.thread.deletedMessage'),
          });
          return (
            <ChatListItem
              key={c.userId}
              onClick={() => onSelect(c.userId)}
              active={c.userId === activeUserId}
              unread={c.unreadCount}
              title={c.userDisplayName ?? '—'}
              time={c.lastMessageAt ? formatDateTime(c.lastMessageAt) : null}
              preview={preview}
              avatar={<Avatar name={c.userDisplayName ?? '?'} color="forest" radius="50% 50% 50% 8px" />}
            />
          );
        })}
        {hasMore && (
          <Center py="xs">
            <Button variant="subtle" color="forest" size="xs" loading={loadingMore} onClick={loadMore}>
              {t('admin.messages.loadMore')}
            </Button>
          </Center>
        )}
      </div>
    </div>
  );
};
