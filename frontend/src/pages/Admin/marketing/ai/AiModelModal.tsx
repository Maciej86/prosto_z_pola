import { Alert, Anchor, Button, Center, Group, Loader, Modal, Select, Stack, Switch, Text, TextInput } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { forestModalHeaderStyles } from '../../../../components/forestModalStyles';
import type { AiModel, AiModelWithKey, AiProvider } from '../../../../types/models';
import { AI_PROVIDERS } from './presets';
import { useAiModelForEdit, useAiModelForm } from './useAiModelForm';

const FormBody = ({ model, onSaved }: { model: AiModelWithKey | null; onSaved: () => void }) => {
  const { t } = useTranslation();
  const { form, setProvider, setBaseUrl, keyCleared, submit, saving, preset } = useAiModelForm(model, onSaved);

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
        <TextInput
          label={t('admin.ai.form.baseUrl')}
          {...form.getInputProps('baseUrl')}
          onChange={(e) => setBaseUrl(e.currentTarget.value)}
        />
        <TextInput label={t('admin.ai.form.model')} description={t('admin.ai.form.modelHint')} {...form.getInputProps('model')} />
        <TextInput
          label={t('admin.ai.form.apiKey')}
          description={t('admin.ai.form.apiKeyHint')}
          autoComplete="off"
          spellCheck={false}
          ff="monospace"
          {...form.getInputProps('apiKey')}
        />
        {keyCleared && (
          <Alert color="yellow" variant="light" p="xs">
            <Text fz="xs">{t('admin.ai.form.keyClearedOnServerChange')}</Text>
          </Alert>
        )}
        <Switch label={t('admin.ai.form.enabled')} color="forest" {...form.getInputProps('enabled', { type: 'checkbox' })} />
        <Group justify="flex-end" mt="sm">
          <Button type="submit" color="forest" loading={saving}>{t('admin.ai.form.save')}</Button>
        </Group>
      </Stack>
    </form>
  );
};

/** Dodawanie / edycja modelu AI. Przy edycji najpierw pobieramy model z kluczem. */
export const AiModelModal = ({
  editing, onClose, onSaved,
}: {
  editing: AiModel | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { t } = useTranslation();
  const { model, loading } = useAiModelForEdit(editing);
  const isEdit = editing !== null && editing !== 'new';
  return (
    <Modal
      opened={editing !== null}
      onClose={onClose}
      title={isEdit ? t('admin.ai.form.editTitle') : t('admin.ai.form.newTitle')}
      centered
      size="lg"
      styles={forestModalHeaderStyles}
    >
      {editing === null ? null : isEdit && (loading || !model) ? (
        <Center p="lg"><Loader color="forest" /></Center>
      ) : (
        <FormBody key={model?.id ?? 'new'} model={isEdit ? model : null} onSaved={onSaved} />
      )}
    </Modal>
  );
};
