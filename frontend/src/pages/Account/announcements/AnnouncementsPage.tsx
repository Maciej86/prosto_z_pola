import { useTranslation } from 'react-i18next';
import { Button, Center, Loader, Stack, Text, Title } from '@mantine/core';
import { AnnouncementCard } from './AnnouncementCard';
import { useAnnouncements } from './useAnnouncements';

/** Zakładka „Ogłoszenia": lista komunikatów systemowych dla użytkownika. */
export const AnnouncementsPage = () => {
  const { t } = useTranslation();
  const a = useAnnouncements();
  const initialLoading = a.loading && a.items.length === 0;

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('announcements.title')}</Title>
        <Text c="dimmed">{t('announcements.lead')}</Text>
      </div>
      {initialLoading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : a.items.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('announcements.empty')}</Text>
      ) : (
        <Stack gap="sm">
          {a.items.map((item) => <AnnouncementCard key={item.id} announcement={item} />)}
        </Stack>
      )}
      {a.hasMore && (
        <Center>
          <Button variant="default" loading={a.loadingMore} onClick={a.loadMore}>
            {t('announcements.loadMore')}
          </Button>
        </Center>
      )}
    </Stack>
  );
};
