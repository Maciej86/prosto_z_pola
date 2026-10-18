import { useState } from 'react';
import { useForm } from '@mantine/form';
import { useTranslation } from 'react-i18next';
import { createAiModel, updateAiModel } from '../../../../api/ai';
import type { AiModel, AiProvider } from '../../../../types/models';
import { useApiNotify } from '../shared/useApiNotify';
import { AI_PRESETS, hasPlaceholder } from './presets';

export interface AiModelFormValues {
  provider: AiProvider;
  label: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  clearKey: boolean;
  enabled: boolean;
}

const LABELS: Record<AiProvider, string> = {
  groq: 'Groq', cloudflare: 'Cloudflare', gemini: 'Gemini', openrouter: 'OpenRouter',
  ollama: 'Ollama', anthropic: 'Claude', custom: '',
};

/** Formularz modelu: nowy (z podpowiedzią dostawcy) albo edycja (klucz tylko, gdy wpisany nowy). */
export const useAiModelForm = (model: AiModel | null, onSaved: () => void) => {
  const { t } = useTranslation();
  const notify = useApiNotify();
  const [saving, setSaving] = useState(false);

  const form = useForm<AiModelFormValues>({
    initialValues: model
      ? { provider: model.provider, label: model.label, baseUrl: model.baseUrl, model: model.model, apiKey: '', clearKey: false, enabled: model.enabled }
      : { provider: 'groq', label: 'Groq', baseUrl: AI_PRESETS.groq.baseUrl, model: AI_PRESETS.groq.model, apiKey: '', clearKey: false, enabled: true },
    validate: {
      label: (v) => (v.trim() ? null : t('admin.ai.form.errors.label')),
      model: (v) => (v.trim() ? null : t('admin.ai.form.errors.model')),
      baseUrl: (v) => {
        if (hasPlaceholder(v)) return t('admin.ai.form.errors.accountId');
        try {
          const u = new URL(v);
          const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
          return u.protocol === 'https:' || (u.protocol === 'http:' && local) ? null : t('admin.ai.form.errors.https');
        } catch {
          return t('admin.ai.form.errors.url');
        }
      },
      apiKey: (v, values) =>
        !model && AI_PRESETS[values.provider].keyRequired && !v.trim() ? t('admin.ai.form.errors.apiKey') : null,
    },
  });

  /** Zmiana dostawcy w NOWYM modelu podstawia jego adres, przykładowy model i nazwę. */
  const setProvider = (provider: AiProvider) => {
    form.setFieldValue('provider', provider);
    if (!model) {
      form.setFieldValue('baseUrl', AI_PRESETS[provider].baseUrl);
      form.setFieldValue('model', AI_PRESETS[provider].model);
      form.setFieldValue('label', LABELS[provider]);
    }
  };

  const submit = form.onSubmit(async (v) => {
    setSaving(true);
    try {
      const payload = {
        provider: v.provider,
        label: v.label.trim(),
        baseUrl: v.baseUrl.trim(),
        model: v.model.trim(),
        enabled: v.enabled,
        ...(v.apiKey.trim() ? { apiKey: v.apiKey.trim() } : {}),
      };
      const env = model
        ? await updateAiModel(model.id, { ...payload, ...(v.clearKey && !v.apiKey.trim() ? { clearKey: true } : {}) })
        : await createAiModel(payload);
      notify.success(env.message);
      onSaved();
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  });

  return { form, setProvider, submit, saving, preset: AI_PRESETS[form.values.provider] };
};
