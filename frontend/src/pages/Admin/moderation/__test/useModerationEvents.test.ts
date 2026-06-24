import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const { listModerationEvents } = vi.hoisted(() => ({ listModerationEvents: vi.fn() }));
vi.mock('../../../../api/moderation', () => ({ listModerationEvents }));

import { useModerationEvents } from '../useModerationEvents';

const mockEvent = {
  id: 1,
  title: 'Dożynki 2026',
  organizerId: 2,
  organizerName: 'Jan Kowalski',
  eventDate: '2026-08-15',
  hidden: false,
  isModerated: false,
  createdAt: '2026-06-23T10:00:00Z',
};

describe('useModerationEvents', () => {
  beforeEach(() => {
    listModerationEvents.mockReset();
    listModerationEvents.mockResolvedValue({ items: [mockEvent], nextCursor: null });
  });

  it('ładuje wydarzenia na starcie', async () => {
    const { result } = renderHook(() => useModerationEvents());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    expect(listModerationEvents).toHaveBeenCalled();
  });

  it('zwraca hasMore=false gdy nextCursor=null', async () => {
    const { result } = renderHook(() => useModerationEvents());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasMore).toBe(false);
  });

  it('obsługuje paginację — hasMore=true gdy nextCursor', async () => {
    listModerationEvents.mockResolvedValueOnce({ items: [mockEvent], nextCursor: 'abc' });
    const { result } = renderHook(() => useModerationEvents());
    await waitFor(() => expect(result.current.hasMore).toBe(true));
  });

  it('loadMore pobiera kolejną stronę', async () => {
    const mockEvent2 = { ...mockEvent, id: 2, title: 'Festyn' };
    listModerationEvents
      .mockResolvedValueOnce({ items: [mockEvent], nextCursor: 'abc' })
      .mockResolvedValueOnce({ items: [mockEvent2], nextCursor: null });

    const { result } = renderHook(() => useModerationEvents());
    await waitFor(() => expect(result.current.items.length).toBe(1));

    act(() => { result.current.loadMore(); });
    await waitFor(() => expect(result.current.items.length).toBe(2));
    expect(result.current.hasMore).toBe(false);
  });

  it('reload resetuje listę i ładuje od nowa', async () => {
    const { result } = renderHook(() => useModerationEvents());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    const callsBefore = listModerationEvents.mock.calls.length;

    act(() => { result.current.reload(); });
    await waitFor(() => expect(listModerationEvents.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  it('domyślna wartość visibility to "all"', () => {
    const { result } = renderHook(() => useModerationEvents());
    expect(result.current.visibility).toBe('all');
  });

  it('zmiana visibility wywołuje nowe pobieranie', async () => {
    const { result } = renderHook(() => useModerationEvents());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    const callsBefore = listModerationEvents.mock.calls.length;

    act(() => { result.current.setVisibility('hidden'); });
    await waitFor(() => expect(listModerationEvents.mock.calls.length).toBeGreaterThan(callsBefore));
    expect(listModerationEvents).toHaveBeenCalledWith('hidden', '', undefined);
  });
});
