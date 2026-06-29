import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAdminAuditLog } from '../useAdminAuditLog';

const listAuditLog = vi.fn().mockResolvedValue({ items: [{ id: 1, action: 'login' }], nextCursor: null });
vi.mock('../../../../api/audit', () => ({ listAuditLog: (f: unknown, c?: string) => listAuditLog(f, c) }));

describe('useAdminAuditLog', () => {
  it('zmiana filtra nie odpala fetchu — dopiero apply() („Pokaż")', async () => {
    const { result } = renderHook(() => useAdminAuditLog());
    await waitFor(() => expect(result.current.items.length).toBe(1)); // ładowanie początkowe

    listAuditLog.mockClear();
    act(() => result.current.setAction('broadcast'));
    // Sama zmiana filtra NIE przeładowuje listy.
    expect(listAuditLog).not.toHaveBeenCalled();

    // Dopiero „Pokaż" stosuje filtr i odpala fetch z nową wartością.
    act(() => result.current.apply());
    await waitFor(() => expect(listAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'broadcast' }), undefined));
  });
});
