import { describe, it, expect, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import '../../../../../core/i18n';
import { useAiModelForm } from '../useAiModelForm';
import type { AiModelWithKey } from '../../../../../types/models';

vi.mock('../../../../../api/ai');

const MODEL: AiModelWithKey = {
  id: 1, label: 'Groq', provider: 'groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama', keyLast4: '1234',
  priority: 10, enabled: true, lastOkAt: null, lastError: null, lastErrorAt: null, usageToday: { ok: 0, failed: 0, tokens: 0 },
  apiKey: 'gsk_secret1234',
};

describe('useAiModelForm', () => {
  it('klucz jest jawny w formularzu edycji', () => {
    const { result } = renderHook(() => useAiModelForm(MODEL, () => {}));
    expect(result.current.form.values.apiKey).toBe('gsk_secret1234');
  });

  it('zmiana serwera czyści klucz (klucz Groq nie poleci do OpenRoutera); ten sam serwer — nie', () => {
    const { result } = renderHook(() => useAiModelForm(MODEL, () => {}));
    act(() => result.current.setBaseUrl('https://api.groq.com/openai/v1/'));
    expect(result.current.form.values.apiKey).toBe('gsk_secret1234');
    expect(result.current.keyCleared).toBe(false);
    act(() => result.current.setBaseUrl('https://openrouter.ai/api/v1'));
    expect(result.current.form.values.apiKey).toBe('');
    expect(result.current.keyCleared).toBe(true);
  });
});
