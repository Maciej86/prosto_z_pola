import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Box, Button, Code, Group, Stack, Text } from '@mantine/core';
import type { AuditRow } from '../../../types/models';
import { formatDateTime } from '../../../core/format/datetime';

/** Formatuje wartość JSON do czytelnego bloku (lub myślnik gdy brak). */
const jsonBlock = (value: unknown, dash: string): string =>
  value === null || value === undefined ? dash : JSON.stringify(value, null, 2);

/** Wiersz audit logu: zwięzłe podsumowanie + rozwijane szczegóły (JSON before/after, IP, UA). */
export const AuditLogRow = ({ row }: { row: AuditRow }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const actor = row.userEmail ?? t('admin.audit.anonymized');
  const entityLabel = t(`admin.audit.entities.${row.entityType}` as never, { defaultValue: row.entityType });

  return (
    <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={2} style={{ minWidth: 0 }}>
          <Group gap="xs">
            <Badge variant="light" color="forest">
              {t(`admin.audit.actions.${row.action}` as never, { defaultValue: row.action })}
            </Badge>
            <Text fz="sm" c="dimmed">
              {entityLabel}{row.entityId !== null ? ` #${row.entityId}` : ''}
            </Text>
          </Group>
          <Group gap={4}>
            <Text fz="xs" c="dimmed">{actor}</Text>
            <Text fz="xs" c="dimmed">·</Text>
            <Text fz="xs" c="dimmed">{formatDateTime(row.createdAt)}</Text>
          </Group>
        </Stack>
        <Button size="xs" variant="subtle" color="gray" onClick={() => setOpen((o) => !o)}>
          {open ? t('admin.audit.collapse') : t('admin.audit.expand')}
        </Button>
      </Group>

      {open && (
        <Stack gap="xs" mt="sm">
          <Group grow align="flex-start" wrap="nowrap">
            <div>
              <Text fz="xs" fw={600} c="dimmed">{t('admin.audit.before')}</Text>
              <Code block style={{ maxHeight: 240, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                {jsonBlock(row.dataBefore, t('admin.audit.noData'))}
              </Code>
            </div>
            <div>
              <Text fz="xs" fw={600} c="dimmed">{t('admin.audit.after')}</Text>
              <Code block style={{ maxHeight: 240, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                {jsonBlock(row.dataAfter, t('admin.audit.noData'))}
              </Code>
            </div>
          </Group>
          <Text fz="xs" c="dimmed">
            {t('admin.audit.ip')}: {row.ip ?? t('admin.audit.noData')} · {t('admin.audit.userAgent')}: {row.userAgent ?? t('admin.audit.noData')}
          </Text>
        </Stack>
      )}
    </Box>
  );
};
