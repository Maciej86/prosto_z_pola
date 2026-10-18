import { Anchor, Badge, Button, Center, Group, Loader, Paper, SegmentedControl, Stack, Text, Title } from '@mantine/core';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatDate } from '../../../../core/format/datetime';
import { CHANNEL_ICONS } from '../shared/channels';
import { monthLabel } from './linkOptions';
import { NewPostModal } from './NewPostModal';
import { STATUS_COLORS } from './status';
import { useStudioList, type StudioFilter } from './useStudioList';

/** Studio treści: kalendarz postów (wg miesiąca) z filtrem statusu. */
export const StudioPage = () => {
  const { t } = useTranslation();
  const s = useStudioList();
  const filters: StudioFilter[] = ['active', 'draft', 'review', 'approved', 'published', 'archived'];

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-start">
        <div>
          <Title order={2}>{t('admin.marketing.studio.title')}</Title>
          <Text c="dimmed">{t('admin.marketing.studio.lead')}</Text>
        </div>
        <Button color="forest" leftSection={<Plus size={16} />} onClick={() => s.setCreating(true)}>
          {t('admin.marketing.studio.new')}
        </Button>
      </Group>

      <SegmentedControl
        value={s.filter}
        onChange={(v) => s.setFilter(v as StudioFilter)}
        data={filters.map((f) => ({ value: f, label: t(`admin.marketing.studio.filters.${f}`) }))}
        w="fit-content"
      />

      {s.error ? (
        <Text c="red">{t('admin.marketing.common.loadError')}</Text>
      ) : s.loading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : s.posts.length === 0 ? (
        <Paper withBorder radius="md" p="lg"><Text c="dimmed">{t('admin.marketing.studio.empty')}</Text></Paper>
      ) : (
        s.groups.map((g) => (
          <Stack key={g.key ?? 'none'} gap="xs">
            <Title order={4} tt="capitalize">{g.key ? monthLabel(g.key) : t('admin.marketing.studio.noDate')}</Title>
            {g.posts.map((p) => (
              <Paper key={p.id} withBorder radius="md" p="sm">
                <Group justify="space-between" wrap="nowrap">
                  <div>
                    <Anchor component={Link} to={`/admin/studio/${p.id}`} fw={600} c="forest.9">{p.title}</Anchor>
                    <Text fz="xs" c="dimmed">
                      {p.plannedFor ? formatDate(p.plannedFor) : t('admin.marketing.studio.noDate')}
                    </Text>
                  </div>
                  <Group gap={6} wrap="nowrap">
                    {p.channels.map((c) => {
                      const Icon = CHANNEL_ICONS[c];
                      const done = p.publishedChannels.includes(c);
                      return (
                        <Badge key={c} variant={done ? 'filled' : 'light'} color={done ? 'blue' : 'gray'} leftSection={<Icon size={12} />}>
                          {t(`admin.marketing.channels.${c}`)}
                        </Badge>
                      );
                    })}
                    <Badge color={STATUS_COLORS[p.status]}>{t(`admin.marketing.status.${p.status}`)}</Badge>
                  </Group>
                </Group>
              </Paper>
            ))}
          </Stack>
        ))
      )}

      <NewPostModal opened={s.creating} onClose={() => s.setCreating(false)} />
    </Stack>
  );
};
