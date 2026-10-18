import { useState } from 'react';
import { Alert, Anchor, Badge, Button, CopyButton, Group, Paper, Select, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { Copy, ExternalLink, RefreshCw, Save, WandSparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '../../../../core/format/datetime';
import type { MarketingGroup, MarketingVariant } from '../../../../types/models';
import { CHANNEL_ICONS, CHANNEL_MAX, GROUP_POST_INTERVAL_DAYS, channelLength, daysSince, prefillsText } from '../shared/channels';
import { IssuesList } from '../shared/IssuesList';

interface VariantCardProps {
  variant: MarketingVariant;
  draft: string;
  dirty: boolean;
  groups: MarketingGroup[];
  approved: boolean;
  generating: boolean;
  /** Trwa generowanie tego kanału — pole tekstu zablokowane, żeby nic nie zginęło. */
  locked: boolean;
  saving: boolean;
  publishing: boolean;
  onDraft: (body: string) => void;
  onSave: () => void;
  onGroup: (groupId: number | null) => void;
  onRegenerate: () => void;
  onCopyOpen: () => void;
  onPublished: (url: string) => void;
}

/** Jeden kanał posta: tekst do edycji, licznik, uwagi zgodności, kopiowanie i publikacja. */
export const VariantCard = (p: VariantCardProps) => {
  const { t } = useTranslation();
  const [publishedUrl, setPublishedUrl] = useState('');
  const { variant: v } = p;
  const Icon = CHANNEL_ICONS[v.channel];
  const max = CHANNEL_MAX[v.channel];
  const length = channelLength(v.channel, p.draft);
  const group = p.groups.find((g) => g.id === v.groupId) ?? null;
  const sinceGroupPost = daysSince(group?.lastPostedAt ?? null);
  const isGroup = v.channel === 'facebook_group';

  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap="sm">
        <Group justify="space-between">
          <Group gap="xs">
            <Icon size={18} />
            <Title order={5}>{t(`admin.marketing.channels.${v.channel}`)}</Title>
            <Badge variant="light" color={v.aiModelLabel ? 'grape' : 'gray'} leftSection={v.aiModelLabel ? <WandSparkles size={12} /> : undefined}>
              {v.aiModelLabel ? t('admin.marketing.editor.byAi', { model: v.aiModelLabel }) : t('admin.marketing.editor.byHand')}
            </Badge>
            {v.publishedAt && <Badge color="blue">{t('admin.marketing.editor.publishedAt', { when: formatDateTime(v.publishedAt) })}</Badge>}
          </Group>
          <Button size="xs" variant="subtle" color="grape" leftSection={<RefreshCw size={14} />} loading={p.generating} disabled={p.locked && !p.generating} onClick={p.onRegenerate}>
            {v.body ? t('admin.marketing.editor.regenerate') : t('admin.marketing.editor.generateOne')}
          </Button>
        </Group>

        {isGroup && (
          <Stack gap={4}>
            <Select
              label={t('admin.marketing.editor.group')}
              placeholder={t('admin.marketing.editor.groupPlaceholder')}
              data={p.groups.map((g) => ({ value: String(g.id), label: g.name }))}
              value={v.groupId ? String(v.groupId) : null}
              onChange={(val) => p.onGroup(val ? Number(val) : null)}
              clearable
            />
            {group && !group.adminOk && <Text fz="xs" c="yellow.8">{t('admin.marketing.editor.groupNoConsent')}</Text>}
            {sinceGroupPost !== null && sinceGroupPost < GROUP_POST_INTERVAL_DAYS && (
              <Text fz="xs" c="yellow.8">{t('admin.marketing.editor.groupTooSoon', { days: sinceGroupPost })}</Text>
            )}
          </Stack>
        )}

        <Textarea
          value={p.draft}
          onChange={(e) => p.onDraft(e.currentTarget.value)}
          autosize
          minRows={4}
          maxRows={16}
          placeholder={t('admin.marketing.editor.emptyVariant')}
          aria-label={t(`admin.marketing.channels.${v.channel}`)}
          disabled={p.locked}
        />
        <Group justify="space-between">
          <Text fz="xs" c={max !== null && length > max ? 'red' : 'dimmed'}>
            {max !== null ? t('admin.marketing.editor.countMax', { count: length, max }) : t('admin.marketing.editor.count', { count: length })}
          </Text>
          <Button size="xs" color="forest" variant="light" leftSection={<Save size={14} />} disabled={!p.dirty} loading={p.saving} onClick={p.onSave}>
            {t('admin.marketing.editor.save')}
          </Button>
        </Group>

        {p.dirty ? <Text fz="xs" c="dimmed">{t('admin.marketing.editor.unsavedIssues')}</Text> : <IssuesList issues={v.issues} />}

        {v.link && (
          <Group gap="xs">
            <Text fz="xs" c="dimmed">{v.channel === 'instagram' ? t('admin.marketing.editor.bioLink') : t('admin.marketing.editor.link')}</Text>
            <Text fz="xs" ff="monospace" style={{ wordBreak: 'break-all' }}>{v.link}</Text>
            <CopyButton value={v.link}>
              {({ copied, copy }) => (
                <Button size="compact-xs" variant="subtle" color="forest" onClick={copy}>{copied ? t('admin.marketing.editor.copiedShort') : t('admin.marketing.editor.copy')}</Button>
              )}
            </CopyButton>
          </Group>
        )}

        <Group gap="xs">
          <CopyButton value={p.draft}>
            {({ copied, copy }) => (
              <Button size="xs" variant="default" leftSection={<Copy size={14} />} onClick={copy} disabled={!p.draft}>
                {copied ? t('admin.marketing.editor.copiedShort') : t('admin.marketing.editor.copy')}
              </Button>
            )}
          </CopyButton>
          <Button
            size="xs"
            color="forest"
            leftSection={<ExternalLink size={14} />}
            disabled={!p.approved || !p.draft || p.dirty || (isGroup && !group)}
            onClick={p.onCopyOpen}
          >
            {prefillsText(v.channel) ? t('admin.marketing.editor.openWithText') : t('admin.marketing.editor.copyOpen')}
          </Button>
          {!p.approved && <Text fz="xs" c="dimmed">{t('admin.marketing.editor.approveFirst')}</Text>}
        </Group>

        {p.approved && !v.publishedAt && (
          <Alert variant="light" color="blue" p="xs">
            <Group gap="xs" align="flex-end">
              <TextInput
                size="xs"
                label={t('admin.marketing.editor.publishedUrl')}
                placeholder="https://"
                value={publishedUrl}
                onChange={(e) => setPublishedUrl(e.currentTarget.value)}
                style={{ flex: 1 }}
              />
              <Button size="xs" color="blue" loading={p.publishing} onClick={() => p.onPublished(publishedUrl)}>
                {t('admin.marketing.editor.markPublished')}
              </Button>
            </Group>
          </Alert>
        )}
        {v.publishedUrl && (
          <Anchor href={v.publishedUrl} target="_blank" rel="noreferrer" fz="xs">{v.publishedUrl}</Anchor>
        )}
      </Stack>
    </Paper>
  );
};
