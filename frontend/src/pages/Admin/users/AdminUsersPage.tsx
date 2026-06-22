import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Loader, Modal, SegmentedControl, Stack, Text, TextInput, Title } from '@mantine/core';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';
import type { AdminUser, AdminUserRoleFilter } from '../../../types/models';
import { useAdminUsers } from './useAdminUsers';
import { AdminUserRow } from './AdminUserRow';

type ActionKind = 'block' | 'unblock' | 'promote' | 'demote' | 'remove';

/** Widok listy użytkowników panelu admina (logika w useAdminUsers). */
export const AdminUsersPage = () => {
  const { t } = useTranslation();
  const u = useAdminUsers();
  const [pending, setPending] = useState<{ kind: ActionKind; user: AdminUser } | null>(null);

  const run = async () => {
    if (!pending) return;
    const { kind, user } = pending;
    setPending(null);
    if (kind === 'block') await u.block(user.id);
    else if (kind === 'unblock') await u.unblock(user.id);
    else if (kind === 'promote') await u.promote(user.id);
    else if (kind === 'demote') await u.demote(user.id);
    else await u.remove(user.id);
  };

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.users.title')}</Title>
        <Text c="dimmed">{t('admin.users.lead')}</Text>
      </div>

      <SegmentedControl
        value={u.role}
        onChange={(v) => u.setRole(v as AdminUserRoleFilter)}
        data={[
          { value: 'all', label: t('admin.users.filter.all') },
          { value: 'farmer', label: t('admin.users.filter.farmer') },
          { value: 'customer', label: t('admin.users.filter.customer') },
          { value: 'admin', label: t('admin.users.filter.admin') },
        ]}
      />
      <TextInput
        placeholder={t('admin.users.search')}
        value={u.query}
        onChange={(e) => u.setQuery(e.currentTarget.value)}
      />

      {u.loading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : u.users.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('admin.users.empty')}</Text>
      ) : (
        <Stack gap={0}>
          {u.users.map((user) => (
            <AdminUserRow
              key={user.id}
              user={user}
              busy={u.busyId === user.id}
              onBlock={() => setPending({ kind: 'block', user })}
              onUnblock={() => setPending({ kind: 'unblock', user })}
              onPromote={() => setPending({ kind: 'promote', user })}
              onDemote={() => setPending({ kind: 'demote', user })}
              onRemove={() => setPending({ kind: 'remove', user })}
            />
          ))}
        </Stack>
      )}

      {u.hasMore && (
        <Center>
          <Button variant="default" loading={u.loadingMore} onClick={u.loadMore}>
            {t('admin.users.loadMore')}
          </Button>
        </Center>
      )}

      <Modal
        opened={pending !== null}
        onClose={() => setPending(null)}
        title={pending ? t(`admin.users.confirm.${pending.kind}.title` as never) : ''}
        centered
        styles={forestModalHeaderStyles}
      >
        {pending && (
          <Stack>
            <Text>{t(`admin.users.confirm.${pending.kind}.body` as never)}</Text>
            <Text fw={600}>{pending.user.displayName} · {pending.user.email}</Text>
            <Button
              color={pending.kind === 'remove' || pending.kind === 'block' ? 'tomato' : 'forest'}
              onClick={run}
            >
              {t(`admin.users.confirm.${pending.kind}.confirm` as never)}
            </Button>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
};
