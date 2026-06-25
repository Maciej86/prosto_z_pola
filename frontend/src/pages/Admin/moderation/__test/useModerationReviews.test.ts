import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const { listModerationReviews } = vi.hoisted(() => ({ listModerationReviews: vi.fn() }));
vi.mock('../../../../api/moderation', () => ({ listModerationReviews }));

import { useModerationReviews } from '../useModerationReviews';

describe('useModerationReviews — zaznaczanie', () => {
  beforeEach(() => {
    listModerationReviews.mockReset();
    listModerationReviews.mockResolvedValue({ items: [{ id: 1 }, { id: 2 }, { id: 3 }], nextCursor: null });
  });

  it('toggle dodaje i usuwa, clearSelection czyści', async () => {
    const { result } = renderHook(() => useModerationReviews());
    act(() => result.current.toggle(1));
    expect(result.current.selected.has(1)).toBe(true);
    act(() => result.current.toggle(1));
    expect(result.current.selected.has(1)).toBe(false);
    act(() => { result.current.toggle(1); result.current.toggle(2); });
    act(() => result.current.clearSelection());
    expect(result.current.selected.size).toBe(0);
  });
});
