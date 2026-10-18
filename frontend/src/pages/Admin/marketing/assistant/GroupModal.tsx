import { Button, Group, Modal, SegmentedControl, Stack, Switch, Text, TextInput, Textarea } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useTranslation } from 'react-i18next';
import { forestModalHeaderStyles } from '../../../../components/forestModalStyles';
import type { GroupAudience, MarketingGroup, MarketingGroupInput } from '../../../../types/models';

const AUDIENCES: GroupAudience[] = ['sellers', 'buyers', 'gardens', 'mixed'];

const Body = ({ group, busy, onSave }: { group: MarketingGroup | null; busy: boolean; onSave: (v: MarketingGroupInput) => void }) => {
  const { t } = useTranslation();
  const form = useForm<MarketingGroupInput>({
    initialValues: {
      name: group?.name ?? '',
      url: group?.url ?? '',
      audience: group?.audience ?? 'mixed',
      adminOk: group?.adminOk ?? false,
      note: group?.note ?? '',
    },
    validate: {
      name: (v) => (v.trim() ? null : t('admin.marketing.groups.errors.name')),
      url: (v) => (/^https?:\/\/\S+$/i.test(v.trim()) ? null : t('admin.marketing.groups.errors.url')),
    },
  });
  return (
    <form onSubmit={form.onSubmit((v) => onSave({ ...v, name: v.name.trim(), url: v.url.trim(), note: v.note?.trim() || null }))}>
      <Stack gap="sm">
        <TextInput label={t('admin.marketing.groups.name')} {...form.getInputProps('name')} />
        <TextInput label={t('admin.marketing.groups.url')} placeholder="https://www.facebook.com/groups/…" {...form.getInputProps('url')} />
        <div>
          <Text fz="sm" fw={500} mb={4}>{t('admin.marketing.groups.audience')}</Text>
          <SegmentedControl
            value={form.values.audience}
            onChange={(v) => form.setFieldValue('audience', v as GroupAudience)}
            data={AUDIENCES.map((a) => ({ value: a, label: t(`admin.marketing.groups.audiences.${a}`) }))}
          />
        </div>
        <Switch label={t('admin.marketing.groups.adminOk')} color="forest" {...form.getInputProps('adminOk', { type: 'checkbox' })} />
        <Textarea label={t('admin.marketing.groups.note')} description={t('admin.marketing.groups.noteHint')} autosize minRows={2} {...form.getInputProps('note')} />
        <Group justify="flex-end">
          <Button type="submit" color="forest" loading={busy}>{t('admin.marketing.common.save')}</Button>
        </Group>
      </Stack>
    </form>
  );
};

export const GroupModal = ({
  editing, busy, onSave, onClose,
}: {
  editing: MarketingGroup | 'new' | null;
  busy: boolean;
  onSave: (v: MarketingGroupInput) => void;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const group = editing && editing !== 'new' ? editing : null;
  return (
    <Modal opened={editing !== null} onClose={onClose} centered styles={forestModalHeaderStyles}
      title={group ? t('admin.marketing.groups.editTitle') : t('admin.marketing.groups.newTitle')}>
      {editing !== null && <Body key={group?.id ?? 'new'} group={group} busy={busy} onSave={onSave} />}
    </Modal>
  );
};
