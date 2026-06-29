import { useTranslation } from 'react-i18next';
import { Button, Center, Group, Loader, Paper, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { AuditLogRow } from './AuditLogRow';
import { useAdminAuditLog } from './useAdminAuditLog';
import type { AuditAction, AuditEntityType } from '../../../types/models';

const ACTIONS: AuditAction[] = [
  'create', 'update', 'archive', 'restore', 'publish', 'hard_delete',
  'login', 'logout', 'register', 'email_verify_sent', 'email_verified', 'email_verify_resent',
  'password_reset_requested', 'password_reset', 'password_change', 'account_delete',
  'block_user', 'unblock_user', 'promote_to_admin', 'demote_from_admin', 'admin_message',
  'moderate_hide', 'moderate_restore', 'admin_edit', 'broadcast',
];
const ENTITIES: AuditEntityType[] = ['offer', 'event', 'review', 'user', 'broadcast', 'message', 'reservation', 'photo'];

/** Strona przeglądarki audit logu: filtry + lista wpisów z rozwijaniem szczegółów. */
export const AdminAuditLogPage = () => {
  const { t } = useTranslation();
  const a = useAdminAuditLog();

  const actionData = ACTIONS.map((v) => ({ value: v, label: t(`admin.audit.actions.${v}` as never, { defaultValue: v }) }));
  const entityData = ENTITIES.map((v) => ({ value: v, label: t(`admin.audit.entities.${v}` as never, { defaultValue: v }) }));

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.audit.title')}</Title>
        <Text c="dimmed">{t('admin.audit.lead')}</Text>
      </div>

      <Group gap="sm" wrap="wrap" align="flex-end">
        <Select
          label={t('admin.audit.filters.action')}
          placeholder={t('admin.audit.filters.allActions')}
          data={actionData}
          value={a.action || null}
          onChange={(v) => a.setAction(v ?? '')}
          clearable searchable
          maw={240}
        />
        <Select
          label={t('admin.audit.filters.entityType')}
          placeholder={t('admin.audit.filters.allEntities')}
          data={entityData}
          value={a.entityType || null}
          onChange={(v) => a.setEntityType(v ?? '')}
          clearable
          maw={200}
        />
        <TextInput
          label={t('admin.audit.filters.search')}
          value={a.q}
          onChange={(e) => a.setQ(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') a.apply(); }}
          maw={240}
        />
        <DatePickerInput
          type="range"
          label={t('admin.audit.filters.dateRange')}
          placeholder={t('admin.audit.filters.datePlaceholder')}
          valueFormat="D MMM YYYY"
          clearable
          value={a.range}
          onChange={a.setRange}
          maw={260}
        />
        <Button color="forest" onClick={a.apply} loading={a.loading}>
          {t('admin.audit.show')}
        </Button>
      </Group>

      {a.loading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : a.items.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('admin.audit.empty')}</Text>
      ) : (
        <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
          {a.items.map((row) => <AuditLogRow key={row.id} row={row} />)}
        </Paper>
      )}

      {!a.loading && a.hasMore && (
        <Center>
          <Button variant="default" loading={a.loadingMore} onClick={a.loadMore}>
            {t('admin.audit.loadMore')}
          </Button>
        </Center>
      )}
    </Stack>
  );
};
