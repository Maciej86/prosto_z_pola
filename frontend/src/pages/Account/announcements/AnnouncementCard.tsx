import { useTranslation } from 'react-i18next';
import { Badge, Group, Paper, Stack, Text } from '@mantine/core';
import type { Announcement } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

/** Karta pojedynczego ogłoszenia w zakładce użytkownika. */
export const AnnouncementCard = ({ announcement }: { announcement: Announcement }) => {
  const { t } = useTranslation();
  return (
    <Paper withBorder radius="md" p="md" bg={announcement.isUnread ? 'forest.0' : undefined}>
      <Stack gap={6}>
        <Group gap="xs" justify="space-between" wrap="nowrap">
          <Text fw={600} c="forest.9">{announcement.subject}</Text>
          {announcement.isUnread && <Badge size="sm" color="tomato">{t('announcements.newBadge')}</Badge>}
        </Group>
        <Text fz="sm" style={{ whiteSpace: 'pre-wrap' }}>{announcement.body}</Text>
        <Text fz="xs" c="dimmed">{formatDate(announcement.createdAt)}</Text>
      </Stack>
    </Paper>
  );
};
