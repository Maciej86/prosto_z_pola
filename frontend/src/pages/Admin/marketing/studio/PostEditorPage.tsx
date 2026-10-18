import { Alert, Anchor, Badge, Button, Center, Group, Loader, Paper, Stack, Text, Title } from '@mantine/core';
import { ArrowLeft, CircleAlert, WandSparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import type { MarketingPost } from '../../../../types/models';
import { ConfirmModal } from '../shared/ConfirmModal';
import { PostMetaFields } from './PostMetaFields';
import { STATUS_COLORS } from './status';
import { usePostEditor } from './usePostEditor';
import { usePostMetaForm, type PostMetaValues } from './usePostMetaForm';
import { VariantCard } from './VariantCard';

/** Karta „o czym jest post” — własny formularz zainicjowany z wczytanego posta. */
const MetaCard = ({ post, saving, onSave }: { post: MarketingPost; saving: boolean; onSave: (v: PostMetaValues) => Promise<boolean> }) => {
  const { t } = useTranslation();
  const form = usePostMetaForm(post);
  // Po udanym zapisie zapisane wartości stają się nowym „punktem zero” (przycisk Zapisz gaśnie).
  const submit = form.onSubmit(async (v) => {
    if (await onSave(v)) form.resetDirty(v);
  });
  return (
    <Paper withBorder radius="md" p="md">
      <form onSubmit={submit}>
        <PostMetaFields form={form} />
        <Group justify="flex-end" mt="sm">
          <Button type="submit" variant="light" color="forest" loading={saving} disabled={!form.isDirty()}>
            {t('admin.marketing.post.save')}
          </Button>
        </Group>
      </form>
    </Paper>
  );
};

/** Edytor posta: fakty → warianty AI per kanał → kontrola zgodności → akceptacja → publikacja. */
export const PostEditorPage = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const e = usePostEditor(Number(id));

  if (e.loading) return <Center p="xl"><Loader color="forest" /></Center>;
  if (e.notFound || !e.post) return <Text c="red">{t('admin.marketing.editor.notFound')}</Text>;
  const post = e.post;

  return (
    <Stack gap="lg">
      <Anchor component={Link} to="/admin/studio" fz="sm" c="forest.9">
        <Group gap={4}><ArrowLeft size={14} />{t('admin.marketing.editor.back')}</Group>
      </Anchor>

      <Group justify="space-between" align="flex-start">
        <Group gap="sm">
          <Title order={2}>{post.title}</Title>
          <Badge color={STATUS_COLORS[post.status]}>{t(`admin.marketing.status.${post.status}`)}</Badge>
        </Group>
        <Group gap="xs">
          <Button color="grape" leftSection={<WandSparkles size={16} />} loading={e.generating === 'all'} disabled={e.generating !== null && e.generating !== 'all'} onClick={e.generateAll}>
            {t('admin.marketing.editor.generateAll')}
          </Button>
          {post.status === 'draft' && (
            <Button variant="light" color="yellow" loading={e.busy === 'submit'} onClick={() => void e.action('submit')}>
              {t('admin.marketing.actions.submit')}
            </Button>
          )}
          {(post.status === 'draft' || post.status === 'review') && (
            <Button color="forest" disabled={!e.canApprove} loading={e.busy === 'approve'} onClick={() => void e.action('approve')}>
              {t('admin.marketing.actions.approve')}
            </Button>
          )}
          {(post.status === 'review' || post.status === 'approved' || post.status === 'archived') && (
            <Button variant="default" loading={e.busy === 'reopen'} onClick={() => void e.action('reopen')}>
              {t('admin.marketing.actions.reopen')}
            </Button>
          )}
          {post.status !== 'archived' && (
            <Button variant="subtle" color="gray" loading={e.busy === 'archive'} onClick={() => void e.action('archive')}>
              {t('admin.marketing.actions.archive')}
            </Button>
          )}
          <Button variant="subtle" color="red" onClick={() => e.setConfirmDelete(true)}>{t('admin.marketing.actions.delete')}</Button>
        </Group>
      </Group>

      {e.blocked.length > 0 && (
        <Alert color="red" icon={<CircleAlert size={18} />} title={t('admin.marketing.editor.blockedTitle')}>
          {t('admin.marketing.editor.blockedBody', { channels: e.blocked.map((c) => t(`admin.marketing.channels.${c}`)).join(', ') })}
        </Alert>
      )}
      {e.dirty.length > 0 && (post.status === 'draft' || post.status === 'review') && (
        <Text fz="sm" c="dimmed">{t('admin.marketing.editor.saveBeforeApprove')}</Text>
      )}

      <MetaCard key={post.id} post={post} saving={e.busy === 'meta'} onSave={e.saveMeta} />

      <Stack gap="md">
        {post.variants.map((v) => (
          <VariantCard
            key={v.channel}
            variant={v}
            draft={e.drafts[v.channel] ?? ''}
            dirty={e.dirty.includes(v.channel)}
            groups={e.groups}
            approved={e.approved}
            generating={e.generating === v.channel}
            locked={e.generating === 'all' || e.generating === v.channel}
            saving={e.busy === `save-${v.channel}`}
            publishing={e.busy === `pub-${v.channel}`}
            onDraft={(body) => e.setDraft(v.channel, body)}
            onSave={() => void e.saveVariant(v.channel)}
            onGroup={(groupId) => void e.saveVariant(v.channel, groupId)}
            onRegenerate={() => void e.generate(v.channel)}
            onCopyOpen={() => void e.copyAndOpen(v.channel)}
            onPublished={(url) => void e.markPublished(v.channel, url)}
          />
        ))}
      </Stack>

      <ConfirmModal
        opened={e.confirmGenerateAll}
        title={t('admin.marketing.editor.generateAllConfirmTitle')}
        body={t('admin.marketing.editor.generateAllConfirmBody', { channels: e.dirty.map((c) => t(`admin.marketing.channels.${c}`)).join(', ') })}
        confirmLabel={t('admin.marketing.editor.generateAllConfirm')}
        onConfirm={() => void e.generate()}
        onClose={() => e.setConfirmGenerateAll(false)}
      />
      <ConfirmModal
        opened={e.confirmDelete}
        title={t('admin.marketing.editor.deleteTitle')}
        body={t('admin.marketing.editor.deleteBody')}
        confirmLabel={t('admin.marketing.actions.delete')}
        submitting={e.busy === 'delete'}
        onConfirm={() => void e.remove()}
        onClose={() => e.setConfirmDelete(false)}
      />
    </Stack>
  );
};
