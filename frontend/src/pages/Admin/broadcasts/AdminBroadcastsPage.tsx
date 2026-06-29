import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Loader, Modal, Paper, Select, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { BroadcastRow } from './BroadcastRow';
import { useAdminBroadcasts } from './useAdminBroadcasts';
import { useBroadcastCompose } from './useBroadcastCompose';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';
import type { BroadcastAudience } from '../../../types/models';

/** Strona wiadomości systemowych: formularz wysyłki + historia ogłoszeń z usuwaniem. */
export const AdminBroadcastsPage = () => {
  const { t } = useTranslation();
  const list = useAdminBroadcasts();
  const compose = useBroadcastCompose(list.reload);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);

  const initialLoading = list.loading && list.items.length === 0;
  const audienceData: { value: BroadcastAudience; label: string }[] = [
    { value: 'all', label: t('admin.broadcasts.compose.audience.all') },
    { value: 'farmers', label: t('admin.broadcasts.compose.audience.farmers') },
    { value: 'customers', label: t('admin.broadcasts.compose.audience.customers') },
  ];

  const confirmDelete = () => { if (pendingDelete !== null) { void list.remove(pendingDelete); setPendingDelete(null); } };

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>{t('admin.broadcasts.title')}</Title>
        <Text c="dimmed">{t('admin.broadcasts.lead')}</Text>
      </div>

      {/* Formularz wysyłki */}
      <Paper withBorder radius="md" p="md">
        <Stack>
          <Select
            label={t('admin.broadcasts.compose.audienceLabel')}
            data={audienceData}
            value={compose.audience}
            onChange={(v) => v && compose.setAudience(v as BroadcastAudience)}
            allowDeselect={false}
            maw={260}
          />
          <TextInput
            label={t('admin.broadcasts.compose.subjectLabel')}
            placeholder={t('admin.broadcasts.compose.subjectPlaceholder')}
            maxLength={160}
            value={compose.subject}
            onChange={(e) => compose.setSubject(e.currentTarget.value)}
          />
          <Textarea
            label={t('admin.broadcasts.compose.bodyLabel')}
            placeholder={t('admin.broadcasts.compose.bodyPlaceholder')}
            autosize minRows={3} maxRows={8} maxLength={2000}
            value={compose.body}
            onChange={(e) => compose.setBody(e.currentTarget.value)}
          />
          <Button
            color="forest"
            loading={compose.submitting}
            disabled={!compose.canSubmit}
            onClick={() => void compose.submit()}
            style={{ alignSelf: 'flex-start' }}
          >
            {t('admin.broadcasts.compose.submit')}
          </Button>
        </Stack>
      </Paper>

      {/* Historia */}
      <div>
        <Title order={3} fz="lg" mb="xs">{t('admin.broadcasts.historyTitle')}</Title>
        {initialLoading ? (
          <Center p="xl"><Loader color="forest" /></Center>
        ) : list.items.length === 0 ? (
          <Text c="dimmed" ta="center" p="xl">{t('admin.broadcasts.empty')}</Text>
        ) : (
          <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
            {list.items.map((b) => (
              <BroadcastRow key={b.id} broadcast={b} busy={list.busyId === b.id} onDelete={() => setPendingDelete(b.id)} />
            ))}
          </Paper>
        )}
        {list.hasMore && (
          <Center mt="md">
            <Button variant="default" loading={list.loadingMore} onClick={list.loadMore}>
              {t('admin.broadcasts.loadMore')}
            </Button>
          </Center>
        )}
      </div>

      {/* Potwierdzenie usunięcia */}
      <Modal
        opened={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title={t('admin.broadcasts.confirmDelete.title')}
        centered
        styles={forestModalHeaderStyles}
      >
        <Stack>
          <Text>{t('admin.broadcasts.confirmDelete.body')}</Text>
          <Button color="tomato" onClick={confirmDelete} style={{ alignSelf: 'flex-end' }}>
            {t('admin.broadcasts.confirmDelete.confirm')}
          </Button>
        </Stack>
      </Modal>
    </Stack>
  );
};
