import { Anchor, Button, Checkbox, Group, Modal, PasswordInput, Select, Stack, Switch, Text, TextInput } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { forestModalHeaderStyles } from '../../../../components/forestModalStyles';
import type { AiModel, AiProvider } from '../../../../types/models';
import { AI_PROVIDERS } from './presets';
import { useAiModelForm } from './useAiModelForm';

const FormBody = ({ model, onSaved }: { model: AiModel | null; onSaved: () => void }) => {
  const { t } = useTranslation();
  const { form, setProvider, submit, saving, preset } = useAiModelForm(model, onSaved);

  return (
    <form onSubmit={submit}>
      <Stack gap="sm">
        <Select
          label={t('admin.ai.form.provider')}
          data={AI_PROVIDERS.map((p) => ({ value: p, label: t(`admin.ai.providers.${p}`) }))}
          value={form.values.provider}
          onChange={(v) => v && setProvider(v as AiProvider)}
          allowDeselect={false}
        />
        <Text fz="xs" c="dimmed">
          {t(`admin.ai.hints.${form.values.provider}`)}
          {preset.consoleUrl && (
            <>
              {' '}
              <Anchor href={preset.consoleUrl} target="_blank" rel="noreferrer" fz="xs">{t('admin.ai.form.console')}</Anchor>
            </>
          )}
        </Text>
        <TextInput label={t('admin.ai.form.label')} {...form.getInputProps('label')} />
        <TextInput label={t('admin.ai.form.baseUrl')} {...form.getInputProps('baseUrl')} />
        <TextInput label={t('admin.ai.form.model')} description={t('admin.ai.form.modelHint')} {...form.getInputProps('model')} />
        <PasswordInput
          label={t('admin.ai.form.apiKey')}
          description={model ? t('admin.ai.form.apiKeyKeep', { last4: model.keyLast4 ?? '—' }) : t('admin.ai.form.apiKeyHint')}
          autoComplete="off"
          {...form.getInputProps('apiKey')}
        />
        {model?.keyLast4 && (
          <Checkbox label={t('admin.ai.form.clearKey')} {...form.getInputProps('clearKey', { type: 'checkbox' })} />
        )}
        <Switch label={t('admin.ai.form.enabled')} color="forest" {...form.getInputProps('enabled', { type: 'checkbox' })} />
        <Group justify="flex-end" mt="sm">
          <Button type="submit" color="forest" loading={saving}>{t('admin.ai.form.save')}</Button>
        </Group>
      </Stack>
    </form>
  );
};

/** Dodawanie / edycja modelu AI. `key` resetuje formularz przy zmianie edytowanego modelu. */
export const AiModelModal = ({
  editing, onClose, onSaved,
}: {
  editing: AiModel | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { t } = useTranslation();
  const model = editing && editing !== 'new' ? editing : null;
  return (
    <Modal
      opened={editing !== null}
      onClose={onClose}
      title={model ? t('admin.ai.form.editTitle') : t('admin.ai.form.newTitle')}
      centered
      size="lg"
      styles={forestModalHeaderStyles}
    >
      {editing !== null && <FormBody key={model?.id ?? 'new'} model={model} onSaved={onSaved} />}
    </Modal>
  );
};
