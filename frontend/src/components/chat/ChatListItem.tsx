import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Group, Text } from '@mantine/core';
import classes from './Chat.module.css';

/**
 * Wspólna pozycja listy czatów. Nawigacja przez `to` (Link — panel użytkownika) ALBO `onClick`
 * (przycisk — panel admina na stanie). `avatar` to gotowy węzeł (np. <Avatar/>), owinięty
 * w klasę stylującą placeholder. Data (`time`) jest pod nazwą, podgląd + licznik niżej.
 */
export interface ChatListItemProps {
  avatar: ReactNode;
  title: string;
  badge?: ReactNode;
  time?: string | null;
  preview: string;
  unread: number;
  active?: boolean;
  to?: string;
  onClick?: () => void;
}

export const ChatListItem = ({
  avatar,
  title,
  badge,
  time,
  preview,
  unread,
  active = false,
  to,
  onClick,
}: ChatListItemProps) => {
  const cls = [classes.item, unread > 0 ? classes.itemUnread : '', active ? classes.itemActive : '']
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      <span className={classes.itemAvatar}>{avatar}</span>
      <div className={classes.itemBody}>
        <Group gap="xs" wrap="nowrap">
          <Text className={classes.itemName} fw={unread > 0 ? 700 : 600} truncate>
            {title}
          </Text>
          {badge}
        </Group>
        {time && (
          <Text fz="xs" c="dimmed">
            {time}
          </Text>
        )}
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text fz="sm" c="dimmed" className={classes.preview}>
            {preview}
          </Text>
          {unread > 0 && (
            <Badge size="sm" circle color="tomato">
              {unread > 99 ? '99+' : unread}
            </Badge>
          )}
        </Group>
      </div>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls} style={{ textAlign: 'left', font: 'inherit' }}>
      {inner}
    </button>
  );
};
