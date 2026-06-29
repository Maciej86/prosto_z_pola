import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAdminReports } from '../useAdminReports';

const listReports = vi.fn().mockResolvedValue({ items: [{ contentType: 'offer', contentId: 1 }], nextCursor: null });
vi.mock('../../../../api/reports', () => ({ listReports: (s: string, c?: string) => listReports(s, c) }));

describe('useAdminReports', () => {
  it('zmiana statusu przeładowuje listę z nowym filtrem', async () => {
    const { result } = renderHook(() => useAdminReports());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    await act(async () => { result.current.setStatus('resolved'); });
    await waitFor(() => expect(listReports).toHaveBeenCalledWith('resolved', undefined));
  });
});
