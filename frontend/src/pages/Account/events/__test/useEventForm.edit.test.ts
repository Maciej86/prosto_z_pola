import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import '../../../../core/i18n'; // inicjuje i18n

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useParams: () => ({ id: '7' }),
}));
const getMyEvent = vi.fn();
const updateEvent = vi.fn();
const createEvent = vi.fn();
vi.mock('../../../../api/events', () => ({
  getMyEvent: (...a: unknown[]) => getMyEvent(...a),
  updateEvent: (...a: unknown[]) => updateEvent(...a),
  createEvent: (...a: unknown[]) => createEvent(...a),
}));
vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }));

import { useEventForm } from '../useEventForm';

const EDIT = {
  name: 'Edytowane', description: '<p>Opis</p>',
  photos: ['/upload/1/3f7c2b1e-9a4d-4c2e-8b1a-2d6e5f4c3b2a.webp'], date: '2026-09-10',
  timeFrom: '10:00', timeTo: '', scheduleMode: 'timed' as const, schedule: [],
};

describe('useEventForm (tryb edycji)', () => {
  beforeEach(() => {
    getMyEvent.mockReset().mockResolvedValue(EDIT);
    updateEvent.mockReset().mockResolvedValue({ message: 'api.events.updated', error: false, data: { id: 7 } });
    createEvent.mockReset();
    mockNavigate.mockReset();
  });

  it('ładuje dane wydarzenia i wystawia isEdit', async () => {
    const { result } = renderHook(() => useEventForm());
    await waitFor(() => expect(result.current.isEdit).toBe(true));
    await waitFor(() => expect(result.current.form.values.name).toBe('Edytowane'));
    expect(getMyEvent).toHaveBeenCalledWith(7);
  });

  it('submit w trybie edycji woła updateEvent, nie createEvent', async () => {
    const { result } = renderHook(() => useEventForm());
    await waitFor(() => expect(result.current.form.values.name).toBe('Edytowane'));
    await act(async () => { await result.current.submit(); });
    expect(updateEvent).toHaveBeenCalledWith(7, expect.objectContaining({ name: 'Edytowane' }));
    expect(createEvent).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/konto/wydarzenia');
  });
});
