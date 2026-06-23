import { useTranslation } from 'react-i18next';
import { ActionIcon, Avatar, Badge, Button, Group, Menu, Stack, Text } from '@mantine/core';
import { Ban, Mail, MoreVertical, RotateCcw, ShieldMinus, ShieldPlus, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import type { AdminUser } from '../../../types/models';
import styles from './AdminUserRow.module.css';

export interface AdminUserRowProps {
  user: AdminUser;
  busy: boolean;
  /** Ostatni wiersz nie rysuje dolnej linii — robi to ramka karty listy. */
  isLast: boolean;
  onBlock: () => void;
  onUnblock: () => void;
  onPromote: () => void;
  onDemote: () => void;
  onRemove: () => void;
  onMessage: () => void;
}

/** Kolor akcentu zależny od roli — spójny z badge'ami panelu (forest/honey/gray). */
const roleColor = (role: AdminUser['role']) =>
  role === 'admin' ? 'forest' : role === 'farmer' ? 'honey' : 'gray';

/**
 * Wiersz listy użytkowników. Czytelność: avatar-inicjał barwiony rolą + jedna główna
 * akcja moderacyjna (blokada), a rzadsze/nieodwracalne akcje w menu „⋮". Zablokowane
 * konto ma subtelne tło `tomato-0`.
 */
export const AdminUserRow = ({ user, busy, isLast, onBlock, onUnblock, onPromote, onDemote, onRemove, onMessage }: AdminUserRowProps) => {
  const { t } = useTranslation();
  const blocked = user.blockedAt !== null;
  const isAdmin = user.role === 'admin';
  const canPromote = user.role === 'customer' && !blocked;

  return (
    <Group
      justify="space-between"
      wrap="nowrap"
      gap="md"
      p="sm"
      className={blocked ? `${styles.row} ${styles.blocked}` : styles.row}
      style={{ borderBottom: isLast ? undefined : '1px solid var(--mantine-color-gray-3)' }}
    >
      <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
        <Avatar name={user.displayName} color={roleColor(user.role)} radius="xl" style={{ flexShrink: 0 }} />
        <Stack gap={2} style={{ minWidth: 0 }}>
          <Group gap="xs" wrap="nowrap">
            <Text fw={600} truncate>{user.displayName}</Text>
            <Badge variant="light" color={roleColor(user.role)} style={{ flexShrink: 0 }}>
              {t(`admin.users.role.${user.role}` as never)}
            </Badge>
            {blocked && (
              <Badge variant="light" color="tomato" style={{ flexShrink: 0 }}>
                {t('admin.users.status.blocked')}
              </Badge>
            )}
          </Group>
          <Text size="sm" c="dimmed" truncate>{user.email}</Text>
        </Stack>
      </Group>

      <Group gap="sm" wrap="nowrap" style={{ flexShrink: 0 }}>
        {user.role === 'farmer' && (
          <Group gap="md" wrap="nowrap" visibleFrom="xs">
            <Group gap={4} wrap="nowrap" aria-label={t('admin.users.reputation.up', { count: user.thumbsUp })}>
              <ThumbsUp size={14} color="var(--mantine-color-forest-6)" />
              <Text size="sm" c="dimmed">{user.thumbsUp}</Text>
            </Group>
            <Group gap={4} wrap="nowrap" aria-label={t('admin.users.reputation.down', { count: user.thumbsDown })}>
              <ThumbsDown size={14} color="var(--mantine-color-tomato-6)" />
              <Text size="sm" c="dimmed">{user.thumbsDown}</Text>
            </Group>
          </Group>
        )}

        {!isAdmin && !blocked && (
          <Button size="xs" variant="light" color="tomato" leftSection={<Ban size={14} />} disabled={busy} onClick={onBlock}>
            {t('admin.users.actions.block')}
          </Button>
        )}
        {!isAdmin && blocked && (
          <Button size="xs" variant="light" color="forest" leftSection={<RotateCcw size={14} />} disabled={busy} onClick={onUnblock}>
            {t('admin.users.actions.unblock')}
          </Button>
        )}

        <Menu position="bottom-end" shadow="md" radius="md" withinPortal>
          <Menu.Target>
            <ActionIcon variant="subtle" color="gray" disabled={busy} aria-label={t('admin.users.actions.more')}>
              <MoreVertical size={18} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>{t('admin.users.actions.menuLabel')}</Menu.Label>
            {canPromote && (
              <Menu.Item leftSection={<ShieldPlus size={16} />} onClick={onPromote}>
                {t('admin.users.actions.promote')}
              </Menu.Item>
            )}
            {isAdmin && (
              <Menu.Item leftSection={<ShieldMinus size={16} />} onClick={onDemote}>
                {t('admin.users.actions.demote')}
              </Menu.Item>
            )}
            {!isAdmin && (
              <Menu.Item leftSection={<Mail size={16} />} onClick={onMessage}>
                {t('admin.users.actions.message')}
              </Menu.Item>
            )}
            <Menu.Item color="tomato" leftSection={<Trash2 size={16} />} onClick={onRemove}>
              {t('admin.users.actions.remove')}
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Group>
    </Group>
  );
};
