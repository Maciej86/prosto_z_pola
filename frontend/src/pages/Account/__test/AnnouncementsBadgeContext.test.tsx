import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { AnnouncementsBadgeProvider, useAnnouncementsBadge } from '../AnnouncementsBadgeContext';

vi.mock('../../../api/announcements', () => ({ announcementsUnreadCount: vi.fn().mockResolvedValue({ count: 4 }) }));

describe('AnnouncementsBadgeContext', () => {
  it('udostępnia licznik nieprzeczytanych', async () => {
    const { result } = renderHook(() => useAnnouncementsBadge(), { wrapper: AnnouncementsBadgeProvider });
    await waitFor(() => expect(result.current.count).toBe(4));
  });
});
