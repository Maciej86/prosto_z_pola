import { useTranslation } from 'react-i18next';
import { Badge, Box, Button, Group, Stack, Text } from '@mantine/core';
import type { Broadcast } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

interface Props {
  broadcast: Broadcast;
  busy: boolean;
  onDelete: () => void;
}

/** Wiersz historii ogłoszeń: odbiorcy + temat + treść + data + autor + usuń. */
export const BroadcastRow = ({ broadcast, busy, onDelete }: Props) => {
  const { t } = useTranslation();
  return (
    <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={4} style={{ minWidth: 0 }}>
          <Group gap="xs">
            <Badge variant="light" color="forest">{t(`admin.broadcasts.audienceBadge.${broadcast.audience}` as never)}</Badge>
            <Text fw={600} c="forest.9" truncate>{broadcast.subject}</Text>
          </Group>
          <Text fz="sm" c="dimmed" lineClamp={2}>{broadcast.body}</Text>
          <Text fz="xs" c="dimmed">
            {formatDate(broadcast.createdAt)} · {t('admin.broadcasts.author', { name: broadcast.createdByName ?? '—' })}
          </Text>
        </Stack>
        <Button size="xs" variant="light" color="tomato" loading={busy} onClick={onDelete}>
          {t('admin.broadcasts.delete')}
        </Button>
      </Group>
    </Box>
  );
};
