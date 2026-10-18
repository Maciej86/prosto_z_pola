import { useEffect, useRef } from 'react';
import {
  ActionIcon, Alert, Anchor, Badge, Button, Group, Paper, Select, Stack, Table, Tabs, Text, Textarea, TextInput, Title,
} from '@mantine/core';
import { Bookmark, Copy, ExternalLink, Info, Pencil, Plus, Save, Trash2, WandSparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDate, formatDateTime } from '../../../../core/format/datetime';
import type { ReplyGoal } from '../../../../types/models';
import { ConfirmModal } from '../shared/ConfirmModal';
import { GROUP_POST_INTERVAL_DAYS, daysSince } from '../shared/channels';
import { IssuesList } from '../shared/IssuesList';
import { buildBookmarklet } from './bookmarklet';
import { GroupModal } from './GroupModal';
import { useGroups } from './useGroups';
import { useReplyAssistant } from './useReplyAssistant';

const GOALS: ReplyGoal[] = ['answer', 'help', 'invite_sellers', 'invite_buyers'];

/**
 * Link-zakładka. React 19 blokuje adresy `javascript:` w JSX (ochrona przed XSS), więc kod
 * naszej (stałej, zaufanej) zakładki wstawiamy przez ref, bezpośrednio do DOM.
 */
const BookmarkletLink = ({ label }: { label: string }) => {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    ref.current?.setAttribute('href', buildBookmarklet(window.location.origin));
  }, []);
  return (
    <Button component="a" ref={ref} variant="light" color="forest" leftSection={<Bookmark size={16} />} onClick={(e) => e.preventDefault()}>
      {label}
    </Button>
  );
};

/** Asystent odpowiedzi do grup: propozycje komentarzy (półręcznie), lista grup, historia. */
export const AssistantPage = () => {
  const { t } = useTranslation();
  const r = useReplyAssistant();
  const g = useGroups();

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>{t('admin.marketing.assistant.title')}</Title>
        <Text c="dimmed">{t('admin.marketing.assistant.lead')}</Text>
      </div>

      <Tabs defaultValue="reply" color="forest">
        <Tabs.List>
          <Tabs.Tab value="reply">{t('admin.marketing.assistant.tabs.reply')}</Tabs.Tab>
          <Tabs.Tab value="groups">{t('admin.marketing.assistant.tabs.groups')}</Tabs.Tab>
          <Tabs.Tab value="history">{t('admin.marketing.assistant.tabs.history')}</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="reply" pt="md">
          <Stack gap="md">
            <Alert color="forest" variant="light" icon={<Info size={18} />}>
              <Text fz="sm">{t('admin.marketing.assistant.why')}</Text>
            </Alert>
            <Paper withBorder radius="md" p="md">
              <Stack gap="sm">
                <Group grow align="flex-start">
                  <Select
                    label={t('admin.marketing.assistant.group')}
                    placeholder={t('admin.marketing.assistant.groupPlaceholder')}
                    data={g.groups.map((x) => ({ value: String(x.id), label: x.name }))}
                    value={r.groupId ? String(r.groupId) : null}
                    onChange={(v) => r.setGroupId(v ? Number(v) : null)}
                    clearable
                  />
                  <TextInput label={t('admin.marketing.assistant.postUrl')} placeholder="https://www.facebook.com/groups/…" value={r.postUrl} onChange={(e) => r.setPostUrl(e.currentTarget.value)} />
                  <Select
                    label={t('admin.marketing.assistant.goal')}
                    data={GOALS.map((x) => ({ value: x, label: t(`admin.marketing.assistant.goals.${x}`) }))}
                    value={r.goal}
                    onChange={(v) => v && r.setGoal(v as ReplyGoal)}
                    allowDeselect={false}
                  />
                </Group>
                <Textarea
                  label={t('admin.marketing.assistant.postText')}
                  description={t('admin.marketing.assistant.postTextHint')}
                  autosize
                  minRows={4}
                  maxRows={12}
                  value={r.postText}
                  onChange={(e) => r.setPostText(e.currentTarget.value)}
                />
                <Group justify="flex-end">
                  <Button color="grape" leftSection={<WandSparkles size={16} />} loading={r.generating} disabled={!r.postText.trim()} onClick={() => void r.generate()}>
                    {t('admin.marketing.assistant.generate')}
                  </Button>
                </Group>
              </Stack>
            </Paper>

            {r.suggestions.length > 0 && (
              <Stack gap="sm">
                {r.modelLabel && <Text fz="xs" c="dimmed">{t('admin.marketing.editor.byAi', { model: r.modelLabel })}</Text>}
                {r.suggestions.map((s, i) => (
                  <Paper key={i} withBorder radius="md" p="md">
                    <Stack gap="xs">
                      <Textarea autosize minRows={2} value={s.text} onChange={(e) => r.editSuggestion(i, e.currentTarget.value)} aria-label={t('admin.marketing.assistant.suggestion', { n: i + 1 })} />
                      <IssuesList issues={s.issues} />
                      <Group gap="xs">
                        <Button size="xs" color="forest" leftSection={r.postUrl ? <ExternalLink size={14} /> : <Copy size={14} />} onClick={() => void r.copyAndOpen(s.text)}>
                          {r.postUrl ? t('admin.marketing.assistant.copyOpen') : t('admin.marketing.editor.copy')}
                        </Button>
                        <Button size="xs" variant="light" color="forest" leftSection={<Save size={14} />} onClick={() => void r.save(s.text)}>
                          {t('admin.marketing.assistant.saveHistory')}
                        </Button>
                      </Group>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            )}

            <Paper withBorder radius="md" p="md">
              <Title order={5}>{t('admin.marketing.assistant.bookmarklet.title')}</Title>
              <Text fz="sm" c="dimmed" mb="sm">{t('admin.marketing.assistant.bookmarklet.how')}</Text>
              <BookmarkletLink label={t('admin.marketing.assistant.bookmarklet.button')} />
            </Paper>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="groups" pt="md">
          <Stack gap="sm">
            <Group justify="space-between">
              <Text fz="sm" c="dimmed">{t('admin.marketing.groups.lead', { days: GROUP_POST_INTERVAL_DAYS })}</Text>
              <Button color="forest" leftSection={<Plus size={16} />} onClick={() => g.setEditing('new')}>{t('admin.marketing.groups.add')}</Button>
            </Group>
            {g.groups.length === 0 ? (
              <Paper withBorder radius="md" p="lg"><Text c="dimmed">{t('admin.marketing.groups.empty')}</Text></Paper>
            ) : (
              <Paper withBorder radius="md" p="xs">
                <Table striped verticalSpacing={6} fz="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{t('admin.marketing.groups.name')}</Table.Th>
                      <Table.Th>{t('admin.marketing.groups.audience')}</Table.Th>
                      <Table.Th>{t('admin.marketing.groups.adminOkShort')}</Table.Th>
                      <Table.Th>{t('admin.marketing.groups.lastPost')}</Table.Th>
                      <Table.Th />
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {g.groups.map((x) => {
                      const days = daysSince(x.lastPostedAt);
                      return (
                        <Table.Tr key={x.id}>
                          <Table.Td>
                            <Anchor href={x.url} target="_blank" rel="noreferrer">{x.name}</Anchor>
                            {x.note && <Text fz="xs" c="dimmed">{x.note}</Text>}
                          </Table.Td>
                          <Table.Td>{t(`admin.marketing.groups.audiences.${x.audience}`)}</Table.Td>
                          <Table.Td>{x.adminOk ? <Badge color="forest" variant="light">{t('admin.marketing.common.yes')}</Badge> : <Badge color="yellow" variant="light">{t('admin.marketing.common.no')}</Badge>}</Table.Td>
                          <Table.Td>
                            {x.lastPostedAt ? formatDate(x.lastPostedAt) : '—'}
                            {days !== null && days < GROUP_POST_INTERVAL_DAYS && (
                              <Text fz="xs" c="yellow.8">{t('admin.marketing.groups.tooSoon', { days: GROUP_POST_INTERVAL_DAYS - days })}</Text>
                            )}
                          </Table.Td>
                          <Table.Td>
                            <Group gap={4} justify="flex-end" wrap="nowrap">
                              <ActionIcon variant="subtle" color="gray" onClick={() => g.setEditing(x)} aria-label={t('admin.marketing.common.edit')}><Pencil size={16} /></ActionIcon>
                              <ActionIcon variant="subtle" color="red" onClick={() => g.setDeleting(x)} aria-label={t('admin.marketing.common.delete')}><Trash2 size={16} /></ActionIcon>
                            </Group>
                          </Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </Paper>
            )}
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="history" pt="md">
          {r.history.length === 0 ? (
            <Paper withBorder radius="md" p="lg"><Text c="dimmed">{t('admin.marketing.assistant.historyEmpty')}</Text></Paper>
          ) : (
            <Stack gap="sm">
              {r.history.map((h) => (
                <Paper key={h.id} withBorder radius="md" p="sm">
                  <Group justify="space-between" align="flex-start" wrap="nowrap">
                    <div>
                      <Text fz="xs" c="dimmed">
                        {formatDateTime(h.createdAt)}
                        {h.groupName && ` · ${h.groupName}`}
                        {h.postUrl && <> · <Anchor href={h.postUrl} target="_blank" rel="noreferrer" fz="xs">{t('admin.marketing.assistant.openPost')}</Anchor></>}
                      </Text>
                      <Text fz="sm" style={{ whiteSpace: 'pre-wrap' }}>{h.reply}</Text>
                    </div>
                    <ActionIcon variant="subtle" color="red" onClick={() => void r.removeHistory(h.id)} aria-label={t('admin.marketing.common.delete')}><Trash2 size={16} /></ActionIcon>
                  </Group>
                </Paper>
              ))}
            </Stack>
          )}
        </Tabs.Panel>
      </Tabs>

      <GroupModal editing={g.editing} busy={g.busy} onSave={(v) => void g.save(v)} onClose={() => g.setEditing(null)} />
      <ConfirmModal
        opened={g.deleting !== null}
        title={t('admin.marketing.groups.deleteTitle')}
        body={t('admin.marketing.groups.deleteBody', { name: g.deleting?.name ?? '' })}
        confirmLabel={t('admin.marketing.common.delete')}
        submitting={g.busy}
        onConfirm={() => void g.confirmDelete()}
        onClose={() => g.setDeleting(null)}
      />
    </Stack>
  );
};
