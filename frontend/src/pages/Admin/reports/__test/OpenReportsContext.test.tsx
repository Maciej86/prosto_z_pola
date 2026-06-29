import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { OpenReportsProvider, useOpenReports } from '../OpenReportsContext';

const reportsOpenCount = vi.fn();
vi.mock('../../../../api/reports', () => ({ reportsOpenCount: () => reportsOpenCount() }));

const wrapper = ({ children }: { children: ReactNode }) => <OpenReportsProvider>{children}</OpenReportsProvider>;

describe('OpenReportsContext', () => {
  it('pobiera licznik przy montażu', async () => {
    reportsOpenCount.mockResolvedValue({ count: 3 });
    const { result } = renderHook(() => useOpenReports(), { wrapper });
    await waitFor(() => expect(result.current.count).toBe(3));
  });

  it('refresh() ponownie pobiera licznik (np. po domknięciu zgłoszenia)', async () => {
    reportsOpenCount.mockResolvedValue({ count: 3 });
    const { result } = renderHook(() => useOpenReports(), { wrapper });
    await waitFor(() => expect(result.current.count).toBe(3));

    reportsOpenCount.mockResolvedValue({ count: 1 });
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.count).toBe(1));
  });
});
