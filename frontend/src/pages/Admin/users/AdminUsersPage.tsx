import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, Center, Flex, Loader, Modal, Paper, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';
import type { AdminUser, AdminUserRoleFilter } from '../../../types/models';
import { useAdminUsers } from './useAdminUsers';
import { AdminUserRow } from './AdminUserRow';

type ActionKind = 'block' | 'unblock' | 'promote' | 'demote' | 'remove';

/** Widok listy użytkowników panelu admina (logika w useAdminUsers). */
export const AdminUsersPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const u = useAdminUsers();
  const [pending, setPending] = useState<{ kind: ActionKind; user: AdminUser } | null>(null);

  // Modal trzymamy otwarty (a przycisk w stanie ładowania) aż do odpowiedzi z API —
  // `busyId` z hooka jest ustawiany synchronicznie na starcie akcji i zerowany po odpowiedzi.
  const submitting = pending !== null && u.busyId === pending.user.id;

  // Blokujemy filtr i szukajkę TYLKO przy pierwszym ładowaniu (wejście na listę). Reload po
  // zmianie filtra/szukajki też ustawia `loading`, ale wtedy `users` zostają — nie blokujemy,
  // żeby nie odbierać focusu szukajce w trakcie pisania.
  const initialLoading = u.loading && u.users.length === 0;

  const run = async () => {
    if (!pending) return;
    const { kind, user } = pending;
    if (kind === 'block') await u.block(user.id);
    else if (kind === 'unblock') await u.unblock(user.id);
    else if (kind === 'promote') await u.promote(user.id);
    else if (kind === 'demote') await u.demote(user.id);
    else await u.remove(user.id);
    setPending(null);
  };

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.users.title')}</Title>
        <Text c="dimmed">{t('admin.users.lead')}</Text>
      </div>

      <Flex direction={{ base: 'column', sm: 'row' }} align={{ sm: 'flex-end' }} gap="sm">
        <Select
          value={u.role}
          onChange={(v) => v && u.setRole(v as AdminUserRoleFilter)}
          allowDeselect={false}
          disabled={initialLoading}
          data={[
            { value: 'all', label: t('admin.users.filter.all') },
            { value: 'farmer', label: t('admin.users.filter.farmer') },
            { value: 'customer', label: t('admin.users.filter.customer') },
            { value: 'admin', label: t('admin.users.filter.admin') },
            { value: 'blocked', label: t('admin.users.filter.blocked') },
          ]}
        />
        <TextInput
          flex={{ sm: 1 }}
          w={{ base: '100%', sm: 'auto' }}
          placeholder={t('admin.users.search')}
          value={u.query}
          onChange={(e) => u.setQuery(e.currentTarget.value)}
          disabled={initialLoading}
        />
      </Flex>

      {u.loading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : u.users.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('admin.users.empty')}</Text>
      ) : (
        <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
          {u.users.map((user, i) => (
            <AdminUserRow
              key={user.id}
              user={user}
              busy={u.busyId === user.id}
              isLast={i === u.users.length - 1}
              onBlock={() => setPending({ kind: 'block', user })}
              onUnblock={() => setPending({ kind: 'unblock', user })}
              onPromote={() => setPending({ kind: 'promote', user })}
              onDemote={() => setPending({ kind: 'demote', user })}
              onRemove={() => setPending({ kind: 'remove', user })}
              onMessage={() =>
                navigate(`/admin/wiadomosci?user=${user.id}&name=${encodeURIComponent(user.displayName)}`)
              }
            />
          ))}
        </Paper>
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
        onClose={() => { if (!submitting) setPending(null); }}
        title={pending ? t(`admin.users.confirm.${pending.kind}.title` as never) : ''}
        centered
        closeOnClickOutside={!submitting}
        closeOnEscape={!submitting}
        withCloseButton={!submitting}
        styles={forestModalHeaderStyles}
      >
        {pending && (
          <Stack>
            <Text>{t(`admin.users.confirm.${pending.kind}.body` as never)}</Text>
            <Text fw={600}>{pending.user.displayName} · {pending.user.email}</Text>
            <Button
              color={pending.kind === 'remove' || pending.kind === 'block' ? 'tomato' : 'forest'}
              onClick={run}
              loading={submitting}
            >
              {t(`admin.users.confirm.${pending.kind}.confirm` as never)}
            </Button>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
};
