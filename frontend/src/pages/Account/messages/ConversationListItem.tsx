import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Group, Text } from '@mantine/core';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { formatDateTime } from '../../../core/format/datetime';
import type { ConversationSummary } from '../../../types/models';
import classes from './Messages.module.css';

/** Boks pojedynczego czatu na liście. Nieprzeczytane — wyróżnione tłem + plakietką. */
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
  // Brak nazwy = druga strona usunęła konto.
  const title = conv.otherFarmName ?? conv.otherDisplayName ?? t('messages.list.deletedUser');

  const previewPrefix = conv.lastSenderId === meId ? t('messages.list.you') : '';
  // lastBody: null = brak wiadomości; '' = tombstone (nadawca usunął konto); inaczej zwykły podgląd.
  const preview =
    conv.lastBody === null
      ? t('messages.list.noMessages')
      : conv.lastBody === ''
        ? t('messages.thread.deletedMessage')
        : `${previewPrefix}${conv.lastBody.replace(/\[\[offer:\d+\]\]/g, '🔗').trim()}`;

  const itemClass = [
    classes.item,
    conv.unreadCount > 0 ? classes.itemUnread : '',
    active ? classes.itemActive : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Link to={`/konto/wiadomosci/${conv.id}`} className={itemClass}>
      <Avatar
        className={classes.itemAvatar}
        src={conv.otherAvatarUrl ? assetUrl(thumbUrlOf(conv.otherAvatarUrl)) : null}
        radius="50% 50% 50% 8px"
      >
        🧑‍🌾
      </Avatar>
      <div className={classes.itemBody}>
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text className={classes.itemName} fw={conv.unreadCount > 0 ? 700 : 600} truncate>
            {title}
          </Text>
          {conv.lastMessageAt && (
            <Text fz="xs" c="dimmed">
              {formatDateTime(conv.lastMessageAt)}
            </Text>
          )}
        </Group>
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text fz="sm" c="dimmed" className={classes.preview}>
            {preview}
          </Text>
          {conv.unreadCount > 0 && (
            <Badge size="sm" circle color="tomato">
              {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
            </Badge>
          )}
        </Group>
      </div>
    </Link>
  );
};
