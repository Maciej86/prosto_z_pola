import {
  ActionIcon, Alert, Anchor, Badge, Button, Center, Group, Loader, Paper, SegmentedControl, Stack, Switch, Tabs, Text, Title,
} from '@mantine/core';
import { Info, Pencil, Plus, RefreshCw, SquarePen, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatDate, formatDateTime } from '../../../../core/format/datetime';
import type { RadarItemStatus } from '../../../../types/models';
import { ConfirmModal } from '../shared/ConfirmModal';
import { SourceModal } from './SourceModal';
import { useRadar } from './useRadar';
import { useRadarSources } from './useRadarSources';

const STATUSES: RadarItemStatus[] = ['new', 'relevant', 'used', 'dismissed'];
const SOURCE_STATUS_COLOR = { ok: 'forest', error: 'red', blocked: 'yellow' } as const;

/** Radar wydarzeń: co dzieje się w okolicy (źródła WWW + nasze wydarzenia) → pomysły na posty. */
export const RadarPage = () => {
  const { t } = useTranslation();
  const r = useRadar();
  const s = useRadarSources();

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-start">
        <div>
          <Title order={2}>{t('admin.marketing.radar.title')}</Title>
          <Text c="dimmed">{t('admin.marketing.radar.lead')}</Text>
        </div>
        <Button color="forest" leftSection={<RefreshCw size={16} />} loading={r.fetching} onClick={() => void r.fetchNow()}>
          {t('admin.marketing.radar.fetchAll')}
        </Button>
      </Group>

      <Tabs defaultValue="items" color="forest">
        <Tabs.List>
          <Tabs.Tab value="items">{t('admin.marketing.radar.tabs.items')}</Tabs.Tab>
          <Tabs.Tab value="own">{t('admin.marketing.radar.tabs.own')}</Tabs.Tab>
          <Tabs.Tab value="sources">{t('admin.marketing.radar.tabs.sources')}</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="items" pt="md">
          <Stack gap="sm">
            <SegmentedControl
              value={r.status}
              onChange={(v) => r.setStatus(v as RadarItemStatus)}
              data={STATUSES.map((x) => ({ value: x, label: t(`admin.marketing.radar.statuses.${x}`) }))}
              w="fit-content"
            />
            {r.loading ? (
              <Center p="xl"><Loader color="forest" /></Center>
            ) : r.items.length === 0 ? (
              <Paper withBorder radius="md" p="lg"><Text c="dimmed">{t('admin.marketing.radar.empty')}</Text></Paper>
            ) : (
              r.items.map((item) => (
                <Paper key={item.id} withBorder radius="md" p="sm">
                  <Group justify="space-between" align="flex-start" wrap="nowrap">
                    <div>
                      <Group gap="xs">
                        {item.url ? <Anchor href={item.url} target="_blank" rel="noreferrer" fw={600}>{item.title}</Anchor> : <Text fw={600}>{item.title}</Text>}
                        {item.eventDate && <Badge variant="light" color="forest">{formatDate(item.eventDate)}</Badge>}
                      </Group>
                      <Text fz="xs" c="dimmed">{[item.place, item.sourceName].filter(Boolean).join(' · ')}</Text>
                      {item.summary && <Text fz="sm" mt={4}>{item.summary}</Text>}
                    </div>
                    <Group gap="xs" wrap="nowrap">
                      {item.status !== 'used' && (
                        <Button size="xs" color="forest" leftSection={<SquarePen size={14} />} loading={r.busyId === item.id} onClick={() => void r.postFromItem(item)}>
                          {t('admin.marketing.radar.createPost')}
                        </Button>
                      )}
                      {item.status === 'new' && (
                        <Button size="xs" variant="light" color="forest" onClick={() => void r.setItemStatus(item, 'relevant')}>{t('admin.marketing.radar.markRelevant')}</Button>
                      )}
                      {item.status !== 'dismissed' ? (
                        <Button size="xs" variant="subtle" color="gray" onClick={() => void r.setItemStatus(item, 'dismissed')}>{t('admin.marketing.radar.dismiss')}</Button>
                      ) : (
                        <Button size="xs" variant="subtle" color="gray" onClick={() => void r.setItemStatus(item, 'new')}>{t('admin.marketing.radar.restore')}</Button>
                      )}
                    </Group>
                  </Group>
                </Paper>
              ))
            )}
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="own" pt="md">
          {r.own.length === 0 ? (
            <Paper withBorder radius="md" p="lg"><Text c="dimmed">{t('admin.marketing.radar.ownEmpty')}</Text></Paper>
          ) : (
            <Stack gap="sm">
              {r.own.map((ev) => (
                <Paper key={ev.id} withBorder radius="md" p="sm">
                  <Group justify="space-between" wrap="nowrap">
                    <div>
                      <Anchor component={Link} to={`/wydarzenia/${ev.id}`} fw={600} c="forest.9">{ev.title}</Anchor>
                      <Text fz="xs" c="dimmed">{formatDate(ev.eventDate)} · {ev.organizer}</Text>
                    </div>
                    <Button size="xs" color="forest" leftSection={<SquarePen size={14} />} onClick={() => void r.postFromOwn(ev)}>
                      {t('admin.marketing.radar.createPost')}
                    </Button>
                  </Group>
                </Paper>
              ))}
            </Stack>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="sources" pt="md">
          <Stack gap="sm">
            <Alert color="forest" variant="light" icon={<Info size={18} />}>
              <Text fz="sm">{t('admin.marketing.radar.sourcesInfo')}</Text>
            </Alert>
            <Group justify="flex-end">
              <Button color="forest" leftSection={<Plus size={16} />} onClick={() => s.setEditing('new')}>{t('admin.marketing.radar.addSource')}</Button>
            </Group>
            {s.sources.length === 0 ? (
              <Paper withBorder radius="md" p="lg"><Text c="dimmed">{t('admin.marketing.radar.sourcesEmpty')}</Text></Paper>
            ) : (
              s.sources.map((src) => (
                <Paper key={src.id} withBorder radius="md" p="sm" opacity={src.enabled ? 1 : 0.6}>
                  <Group justify="space-between" align="flex-start" wrap="nowrap">
                    <div>
                      <Group gap="xs">
                        <Text fw={600}>{src.name}</Text>
                        <Badge variant="light" color="gray">{t(`admin.marketing.radar.kinds.${src.kind}`)}</Badge>
                        {src.lastStatus && (
                          <Badge variant="light" color={SOURCE_STATUS_COLOR[src.lastStatus]}>{t(`admin.marketing.radar.sourceStatus.${src.lastStatus}`)}</Badge>
                        )}
                      </Group>
                      <Anchor href={src.url} target="_blank" rel="noreferrer" fz="xs">{src.url}</Anchor>
                      {src.lastFetchedAt && (
                        <Text fz="xs" c="dimmed">{t('admin.marketing.radar.lastFetch', { when: formatDateTime(src.lastFetchedAt), found: src.lastFound ?? 0 })}</Text>
                      )}
                      {src.lastError && <Text fz="xs" c="red.7">{src.lastError}</Text>}
                    </div>
                    <Group gap="xs" wrap="nowrap">
                      <Switch checked={src.enabled} color="forest" onChange={() => void s.toggle(src)} aria-label={t('admin.marketing.radar.enabled')} />
                      <Button size="xs" variant="light" color="forest" loading={s.fetchingId === src.id} onClick={() => void s.fetchOne(src)}>
                        {t('admin.marketing.radar.fetchOne')}
                      </Button>
                      <ActionIcon variant="subtle" color="gray" onClick={() => s.setEditing(src)} aria-label={t('admin.marketing.common.edit')}><Pencil size={16} /></ActionIcon>
                      <ActionIcon variant="subtle" color="red" onClick={() => s.setDeleting(src)} aria-label={t('admin.marketing.common.delete')}><Trash2 size={16} /></ActionIcon>
                    </Group>
                  </Group>
                </Paper>
              ))
            )}
          </Stack>
        </Tabs.Panel>
      </Tabs>

      <SourceModal editing={s.editing} busy={s.busy} onSave={(v) => void s.save(v)} onClose={() => s.setEditing(null)} />
      <ConfirmModal
        opened={s.deleting !== null}
        title={t('admin.marketing.radar.deleteTitle')}
        body={t('admin.marketing.radar.deleteBody', { name: s.deleting?.name ?? '' })}
        confirmLabel={t('admin.marketing.common.delete')}
        submitting={s.busy}
        onConfirm={() => void s.confirmDelete()}
        onClose={() => s.setDeleting(null)}
      />
    </Stack>
  );
};
