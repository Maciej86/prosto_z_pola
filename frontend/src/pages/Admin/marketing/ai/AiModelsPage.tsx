import { ActionIcon, Alert, Badge, Button, Center, Group, Loader, Paper, Stack, Switch, Text, Title, Tooltip } from '@mantine/core';
import { ArrowDown, ArrowUp, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTk } from '../../../../core/i18n/useTk';
import { formatDateTime } from '../../../../core/format/datetime';
import { ConfirmModal } from '../shared/ConfirmModal';
import { AiModelModal } from './AiModelModal';
import { AI_PRESETS } from './presets';
import { useAiModels } from './useAiModels';

/** „Modele AI”: dostawcy tekstów dla Studia, Asystenta i Radaru — kolejka prób wg priorytetu. */
export const AiModelsPage = () => {
  const { t } = useTranslation();
  const { tk } = useTk();
  const a = useAiModels();

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-start">
        <div>
          <Title order={2}>{t('admin.ai.title')}</Title>
          <Text c="dimmed">{t('admin.ai.lead')}</Text>
        </div>
        <Button color="forest" leftSection={<Plus size={16} />} onClick={() => a.setEditing('new')}>{t('admin.ai.add')}</Button>
      </Group>

      <Alert color="forest" variant="light" icon={<Info size={18} />} title={t('admin.ai.info.title')}>
        <Stack gap={4}>
          <Text fz="sm">{t('admin.ai.info.order')}</Text>
          <Text fz="sm">{t('admin.ai.info.free')}</Text>
          <Text fz="sm">{t('admin.ai.info.privacy')}</Text>
        </Stack>
      </Alert>

      {a.error ? (
        <Text c="red">{t('admin.ai.error')}</Text>
      ) : a.loading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : a.models.length === 0 ? (
        <Paper withBorder radius="md" p="lg"><Text c="dimmed">{t('admin.ai.empty')}</Text></Paper>
      ) : (
        <Stack gap="sm">
          {a.models.map((m, i) => {
            const result = a.testResults[m.id];
            return (
              <Paper key={m.id} withBorder radius="md" p="md" opacity={m.enabled ? 1 : 0.6}>
                <Group justify="space-between" align="flex-start" wrap="nowrap">
                  <Group gap="sm" align="flex-start" wrap="nowrap">
                    <Stack gap={0} align="center">
                      <ActionIcon variant="subtle" color="gray" disabled={i === 0} onClick={() => void a.move(i, -1)} aria-label={t('admin.ai.up')}>
                        <ArrowUp size={16} />
                      </ActionIcon>
                      <Text fw={700} fz="sm">{i + 1}</Text>
                      <ActionIcon variant="subtle" color="gray" disabled={i === a.models.length - 1} onClick={() => void a.move(i, 1)} aria-label={t('admin.ai.down')}>
                        <ArrowDown size={16} />
                      </ActionIcon>
                    </Stack>
                    <div>
                      <Group gap="xs">
                        <Text fw={700}>{m.label}</Text>
                        <Badge variant="light" color="gray">{t(`admin.ai.providers.${m.provider}`)}</Badge>
                        {AI_PRESETS[m.provider].free && <Badge variant="light" color="forest">{t('admin.ai.freeBadge')}</Badge>}
                      </Group>
                      <Text fz="sm" ff="monospace">{m.model}</Text>
                      <Text fz="xs" c="dimmed">{m.baseUrl}</Text>
                      <Text fz="xs" c="dimmed">
                        {m.keyLast4 ? t('admin.ai.key', { last4: m.keyLast4 }) : t('admin.ai.noKey')}
                        {' · '}
                        {t('admin.ai.usage', { ok: m.usageToday.ok, failed: m.usageToday.failed, tokens: m.usageToday.tokens })}
                      </Text>
                      {m.lastError && (
                        <Text fz="xs" c="red.7">
                          {t('admin.ai.lastError', { when: m.lastErrorAt ? formatDateTime(m.lastErrorAt) : '—' })} {m.lastError}
                        </Text>
                      )}
                      {result && (
                        'error' in result
                          ? <Text fz="xs" c="red.7">{t('admin.ai.testFailed')} {tk(result.error)}</Text>
                          : <Text fz="xs" c="forest.7">{t('admin.ai.testOk', { ms: result.latencyMs })} „{result.sample}”</Text>
                      )}
                    </div>
                  </Group>
                  <Group gap="xs" wrap="nowrap">
                    <Tooltip label={m.enabled ? t('admin.ai.disable') : t('admin.ai.enable')}>
                      <Switch checked={m.enabled} color="forest" onChange={() => void a.toggle(m)} aria-label={t('admin.ai.enable')} />
                    </Tooltip>
                    <Button size="xs" variant="light" color="forest" loading={a.testing === m.id} onClick={() => void a.test(m)}>
                      {t('admin.ai.test')}
                    </Button>
                    <ActionIcon variant="subtle" color="gray" onClick={() => a.setEditing(m)} aria-label={t('admin.ai.edit')}><Pencil size={16} /></ActionIcon>
                    <ActionIcon variant="subtle" color="red" onClick={() => a.setDeleting(m)} aria-label={t('admin.ai.delete')}><Trash2 size={16} /></ActionIcon>
                  </Group>
                </Group>
              </Paper>
            );
          })}
        </Stack>
      )}

      <AiModelModal
        editing={a.editing}
        onClose={() => a.setEditing(null)}
        onSaved={() => { a.setEditing(null); void a.reload(); }}
      />
      <ConfirmModal
        opened={a.deleting !== null}
        title={t('admin.ai.deleteTitle')}
        body={t('admin.ai.deleteBody', { label: a.deleting?.label ?? '' })}
        confirmLabel={t('admin.ai.delete')}
        submitting={a.busy}
        onConfirm={() => void a.confirmDelete()}
        onClose={() => a.setDeleting(null)}
      />
    </Stack>
  );
};
