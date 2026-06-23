import { useTranslation } from 'react-i18next';
import { Avatar, Badge } from '@mantine/core';
import { ShieldCheck } from 'lucide-react';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { formatDateTime } from '../../../core/format/datetime';
import { buildPreview } from '../../../core/format/mentions';
import { ChatListItem } from '../../../components/chat/ChatListItem';
import type { ConversationSummary } from '../../../types/models';

/** Pozycja czatu na liście (panel użytkownika) — adapter danych na wspólny `ChatListItem`. */
export const ConversationListItem = ({
  conv,
  meId,
  active = false,
}: {
  conv: ConversationSummary;
  meId: number;
  active?: boolean;
}) => {
  const { t } = useTranslation();

  const isAdmin = conv.kind === 'admin';
  const to = isAdmin ? '/konto/wiadomosci/administracja' : `/konto/wiadomosci/${conv.id}`;
  // Brak nazwy = druga strona usunęła konto.
  const title = isAdmin
    ? t('messages.admin.label')
    : (conv.otherFarmName ?? conv.otherDisplayName ?? t('messages.list.deletedUser'));

  const previewPrefix = conv.lastSenderId === meId ? t('messages.list.you') : '';
  const preview = buildPreview(conv.lastBody, previewPrefix, {
    empty: t('messages.list.noMessages'),
    deleted: t('messages.thread.deletedMessage'),
  });

  return (
    <ChatListItem
      to={to}
      active={active}
      unread={conv.unreadCount}
      title={title}
      time={conv.lastMessageAt ? formatDateTime(conv.lastMessageAt) : null}
      preview={preview}
      avatar={
        <Avatar
          src={!isAdmin && conv.otherAvatarUrl ? assetUrl(thumbUrlOf(conv.otherAvatarUrl)) : null}
          radius="50% 50% 50% 8px"
        >
          {isAdmin ? <ShieldCheck size={20} /> : '🧑‍🌾'}
        </Avatar>
      }
      badge={
        isAdmin ? (
          <Badge size="sm" color="forest" leftSection={<ShieldCheck size={12} />}>
            {t('messages.admin.label')}
          </Badge>
        ) : undefined
      }
    />
  );
};
