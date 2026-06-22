import { useTranslation } from 'react-i18next';
import { Badge, Button, Group, Stack, Text } from '@mantine/core';
import type { AdminUser } from '../../../types/models';

export interface AdminUserRowProps {
  user: AdminUser;
  busy: boolean;
  onBlock: () => void;
  onUnblock: () => void;
  onPromote: () => void;
  onDemote: () => void;
  onRemove: () => void;
}

/** Wiersz listy użytkowników: dane + akcje zależne od roli/statusu. */
export const AdminUserRow = ({ user, busy, onBlock, onUnblock, onPromote, onDemote, onRemove }: AdminUserRowProps) => {
  const { t } = useTranslation();
  const blocked = user.blockedAt !== null;
  const isAdmin = user.role === 'admin';
  return (
    <Group justify="space-between" wrap="nowrap" p="sm" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Stack gap={2} style={{ minWidth: 0 }}>
        <Group gap="xs">
          <Text fw={600} truncate>{user.displayName}</Text>
          <Badge variant="light" color={isAdmin ? 'forest' : user.role === 'farmer' ? 'honey' : 'gray'}>
            {t(`admin.users.role.${user.role}` as never)}
          </Badge>
          {blocked && <Badge variant="light" color="tomato">{t('admin.users.status.blocked')}</Badge>}
        </Group>
        <Text size="sm" c="dimmed" truncate>{user.email}</Text>
        <Text size="xs" c="dimmed">👍 {user.thumbsUp} · 👎 {user.thumbsDown}</Text>
      </Stack>
      <Group gap="xs" wrap="nowrap">
        {!isAdmin && !blocked && <Button size="xs" variant="light" color="tomato" disabled={busy} onClick={onBlock}>{t('admin.users.actions.block')}</Button>}
        {!isAdmin && blocked && <Button size="xs" variant="light" color="forest" disabled={busy} onClick={onUnblock}>{t('admin.users.actions.unblock')}</Button>}
        {user.role === 'customer' && !blocked && <Button size="xs" variant="subtle" disabled={busy} onClick={onPromote}>{t('admin.users.actions.promote')}</Button>}
        {isAdmin && <Button size="xs" variant="subtle" disabled={busy} onClick={onDemote}>{t('admin.users.actions.demote')}</Button>}
        <Button size="xs" variant="subtle" color="tomato" disabled={busy} onClick={onRemove}>{t('admin.users.actions.remove')}</Button>
      </Group>
    </Group>
  );
};
