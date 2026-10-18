import { Button, Group, Modal, SegmentedControl, Stack, Switch, Text, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useTranslation } from 'react-i18next';
import { forestModalHeaderStyles } from '../../../../components/forestModalStyles';
import type { RadarSource, RadarSourceInput } from '../../../../types/models';

const Body = ({ source, busy, onSave }: { source: RadarSource | null; busy: boolean; onSave: (v: RadarSourceInput) => void }) => {
  const { t } = useTranslation();
  const form = useForm<RadarSourceInput>({
    initialValues: { name: source?.name ?? '', url: source?.url ?? '', kind: source?.kind ?? 'page', enabled: source?.enabled ?? true },
    validate: {
      name: (v) => (v.trim() ? null : t('admin.marketing.radar.errors.name')),
      url: (v) => (/^https?:\/\/\S+$/i.test(v.trim()) ? null : t('admin.marketing.radar.errors.url')),
    },
  });
  return (
    <form onSubmit={form.onSubmit((v) => onSave({ ...v, name: v.name.trim(), url: v.url.trim() }))}>
      <Stack gap="sm">
        <TextInput label={t('admin.marketing.radar.sourceName')} placeholder={t('admin.marketing.radar.sourceNamePh')} {...form.getInputProps('name')} />
        <TextInput label={t('admin.marketing.radar.sourceUrl')} placeholder="https://" {...form.getInputProps('url')} />
        <div>
          <Text fz="sm" fw={500} mb={4}>{t('admin.marketing.radar.kind')}</Text>
          <SegmentedControl
            value={form.values.kind}
            onChange={(v) => form.setFieldValue('kind', v as RadarSourceInput['kind'])}
            data={[
              { value: 'page', label: t('admin.marketing.radar.kinds.page') },
              { value: 'rss', label: t('admin.marketing.radar.kinds.rss') },
            ]}
          />
          <Text fz="xs" c="dimmed" mt={4}>{t('admin.marketing.radar.kindHint')}</Text>
        </div>
        <Switch label={t('admin.marketing.radar.enabled')} color="forest" {...form.getInputProps('enabled', { type: 'checkbox' })} />
        <Group justify="flex-end">
          <Button type="submit" color="forest" loading={busy}>{t('admin.marketing.common.save')}</Button>
        </Group>
      </Stack>
    </form>
  );
};

export const SourceModal = ({
  editing, busy, onSave, onClose,
}: {
  editing: RadarSource | 'new' | null;
  busy: boolean;
  onSave: (v: RadarSourceInput) => void;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const source = editing && editing !== 'new' ? editing : null;
  return (
    <Modal opened={editing !== null} onClose={onClose} centered styles={forestModalHeaderStyles}
      title={source ? t('admin.marketing.radar.editSource') : t('admin.marketing.radar.newSource')}>
      {editing !== null && <Body key={source?.id ?? 'new'} source={source} busy={busy} onSave={onSave} />}
    </Modal>
  );
};
