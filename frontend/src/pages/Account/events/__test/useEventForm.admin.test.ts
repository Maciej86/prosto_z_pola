import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { getMyEvent, updateEvent, createEvent } = vi.hoisted(() => ({
  getMyEvent: vi.fn(),
  updateEvent: vi.fn(),
  createEvent: vi.fn(),
}));

vi.mock('../../../../api/events', () => ({
  getMyEvent, updateEvent, createEvent,
  getMyEvents: vi.fn(), deleteEvent: vi.fn(), hideEvent: vi.fn(), showEvent: vi.fn(),
  getPublicEvent: vi.fn(), joinEvent: vi.fn(), leaveEvent: vi.fn(),
  getAttendingEvents: vi.fn(), getPublicEvents: vi.fn(), getFarmerEvents: vi.fn(),
}));

const navigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ id: '5' }),
}));

vi.mock('../../../../core/i18n/useTk', () => ({
  useTk: () => ({ t: (k: string) => k, tk: (k: string) => k }),
}));

import { useEventForm } from '../useEventForm';

const EDIT_DATA = {
  name: 'Wydarzenie', description: '<p>Opis wydarzenia</p>', photos: ['https://example.com/img.jpg'],
  date: '2026-07-01', timeFrom: '10:00', timeTo: '', scheduleMode: 'loose', schedule: [],
};

describe('useEventForm — tryb admin (override)', () => {
  beforeEach(() => { vi.clearAllMocks(); getMyEvent.mockResolvedValue(EDIT_DATA); });

  it('wczytanie woła onLoadOverride zamiast getMyEvent', async () => {
    const onLoadOverride = vi.fn().mockResolvedValue(EDIT_DATA);
    const { result } = renderHook(() => useEventForm({ onLoadOverride, redirectTo: '/admin/moderacja' }));
    await waitFor(() => expect(result.current.loadingEdit).toBe(false));
    expect(onLoadOverride).toHaveBeenCalledWith(5);
    expect(getMyEvent).not.toHaveBeenCalled();
  });

  it('submit woła onSubmitOverride zamiast updateEvent', async () => {
    const onSubmitOverride = vi.fn().mockResolvedValue({ id: 5 });
    const { result } = renderHook(() => useEventForm({ onSubmitOverride, redirectTo: '/admin/moderacja' }));
    await waitFor(() => expect(result.current.loadingEdit).toBe(false));
    await act(async () => { await result.current.submit(); });
    expect(onSubmitOverride).toHaveBeenCalled();
    expect(updateEvent).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/admin/moderacja');
  });
});
