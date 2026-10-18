import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../../core/i18n';
import { theme } from '../../../../../core/theme';
import { AiModelsPage } from '../AiModelsPage';
import * as api from '../../../../../api/ai';

vi.mock('../../../../../api/ai');

describe('AiModelsPage', () => {
  it('lista w kolejności prób: klucz tylko jako końcówka, zużycie dzisiaj, ostatni błąd', async () => {
    vi.mocked(api.listAiModels).mockResolvedValue([
      {
        id: 1, label: 'Groq Llama', provider: 'groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile',
        keyLast4: 'abcd', priority: 10, enabled: true, lastOkAt: null, lastError: 'rate_limit: limit', lastErrorAt: '2026-10-18T09:00:00Z',
        usageToday: { ok: 12, failed: 1, tokens: 3400 },
      },
      {
        id: 2, label: 'Ollama', provider: 'ollama', baseUrl: 'http://localhost:11434/v1', model: 'llama3.1',
        keyLast4: null, priority: 20, enabled: false, lastOkAt: null, lastError: null, lastErrorAt: null,
        usageToday: { ok: 0, failed: 0, tokens: 0 },
      },
    ]);
    render(<MantineProvider theme={theme}><AiModelsPage /></MantineProvider>);
    expect(await screen.findByText('Groq Llama')).toBeInTheDocument();
    expect(screen.getByText(/klucz …abcd/)).toBeInTheDocument();
    expect(screen.getByText(/dziś: 12 udanych · 1 błędów · 3400 tokenów/)).toBeInTheDocument();
    expect(screen.getByText(/rate_limit: limit/)).toBeInTheDocument();
    expect(screen.getByText(/bez klucza/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Wyżej w kolejce' })[0]).toBeDisabled();
  });
});
