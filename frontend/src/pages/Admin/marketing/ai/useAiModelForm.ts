import { useEffect, useState } from 'react';
import { useForm } from '@mantine/form';
import { useTranslation } from 'react-i18next';
import { createAiModel, getAiModel, updateAiModel } from '../../../../api/ai';
import type { AiModel, AiModelWithKey, AiProvider } from '../../../../types/models';
import { useApiNotify } from '../shared/useApiNotify';
import { AI_PRESETS, hasPlaceholder } from './presets';

export interface AiModelFormValues {
  provider: AiProvider;
  label: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  enabled: boolean;
}

const LABELS: Record<AiProvider, string> = {
  groq: 'Groq', cloudflare: 'Cloudflare', gemini: 'Gemini', openrouter: 'OpenRouter',
  ollama: 'Ollama', anthropic: 'Claude', custom: '',
};

/** Czy dwa adresy API wskazują inny serwer (protokół + host + port) — zgodnie z backendem. */
export const originChanged = (a: string, b: string): boolean => {
  try {
    return new URL(a).origin !== new URL(b).origin;
  } catch {
    return a.trim() !== b.trim();
  }
};

/** Pobiera model z kluczem do formularza edycji (null = nowy model). */
export const useAiModelForEdit = (editing: AiModel | 'new' | null) => {
  const [model, setModel] = useState<AiModelWithKey | null>(null);
  const [loading, setLoading] = useState(false);
  const id = editing && editing !== 'new' ? editing.id : null;

  useEffect(() => {
    if (id === null) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await getAiModel(id);
        if (!cancelled) setModel(data);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return { model: id === null ? null : model?.id === id ? model : null, loading: id !== null && (loading || model?.id !== id) };
};

/**
 * Formularz modelu: klucz API jest JAWNY i edytowalny (decyzja autora). Bezpiecznik: zmiana
 * serwera (adresu albo dostawcy) czyści pole klucza — klucz jednego dostawcy nie poleci do innego.
 * Puste pole przy zapisie = usuń zapisany klucz.
 */
export const useAiModelForm = (model: AiModelWithKey | null, onSaved: () => void) => {
  const { t } = useTranslation();
  const notify = useApiNotify();
  const [saving, setSaving] = useState(false);
  const [keyCleared, setKeyCleared] = useState(false);

  const form = useForm<AiModelFormValues>({
    initialValues: model
      ? { provider: model.provider, label: model.label, baseUrl: model.baseUrl, model: model.model, apiKey: model.apiKey ?? '', enabled: model.enabled }
      : { provider: 'groq', label: 'Groq', baseUrl: AI_PRESETS.groq.baseUrl, model: AI_PRESETS.groq.model, apiKey: '', enabled: true },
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
      apiKey: (v, values) => (AI_PRESETS[values.provider].keyRequired && !v.trim() ? t('admin.ai.form.errors.apiKey') : null),
    },
  });

  /** Czyści klucz, jeśli nowy adres wskazuje inny serwer niż ten, do którego klucz należał. */
  const clearKeyIfServerChanged = (nextBaseUrl: string) => {
    const keyOrigin = model?.baseUrl ?? form.values.baseUrl;
    if (form.values.apiKey && originChanged(keyOrigin, nextBaseUrl)) {
      form.setFieldValue('apiKey', '');
      setKeyCleared(true);
    }
  };

  const setBaseUrl = (value: string) => {
    clearKeyIfServerChanged(value);
    form.setFieldValue('baseUrl', value);
  };

  /** Zmiana dostawcy w NOWYM modelu podstawia jego adres, przykładowy model i nazwę. */
  const setProvider = (provider: AiProvider) => {
    form.setFieldValue('provider', provider);
    if (!model) {
      clearKeyIfServerChanged(AI_PRESETS[provider].baseUrl);
      form.setFieldValue('baseUrl', AI_PRESETS[provider].baseUrl);
      form.setFieldValue('model', AI_PRESETS[provider].model);
      form.setFieldValue('label', LABELS[provider]);
    }
  };

  const submit = form.onSubmit(async (v) => {
    setSaving(true);
    try {
      const apiKey = v.apiKey.trim();
      const payload = {
        provider: v.provider,
        label: v.label.trim(),
        baseUrl: v.baseUrl.trim(),
        model: v.model.trim(),
        enabled: v.enabled,
        ...(apiKey ? { apiKey } : {}),
      };
      const env = model
        ? await updateAiModel(model.id, { ...payload, ...(!apiKey && model.apiKey ? { clearKey: true } : {}) })
        : await createAiModel(payload);
      notify.success(env.message);
      onSaved();
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  });

  return { form, setProvider, setBaseUrl, keyCleared, submit, saving, preset: AI_PRESETS[form.values.provider] };
};
