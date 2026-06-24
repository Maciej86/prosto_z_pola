import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { listModerationOffers } = vi.hoisted(() => ({ listModerationOffers: vi.fn() }));
vi.mock('../../../../api/moderation', () => ({ listModerationOffers }));

import { useModerationOffers } from '../useModerationOffers';

describe('useModerationOffers', () => {
  beforeEach(() => {
    listModerationOffers.mockReset();
    listModerationOffers.mockResolvedValue({ items: [{ id: 1, title: 'Jabłka', status: 'active', sellerId: 2, sellerName: 'Jan', isModerated: false, archivedReason: null, createdAt: '2026-06-23T10:00:00Z' }], nextCursor: null });
  });
  it('ładuje oferty na starcie', async () => {
    const { result } = renderHook(() => useModerationOffers());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    expect(listModerationOffers).toHaveBeenCalled();
  });
});
