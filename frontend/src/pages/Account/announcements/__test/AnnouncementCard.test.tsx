import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { AnnouncementCard } from '../AnnouncementCard';
import type { Announcement } from '../../../../types/models';

const a: Announcement = { id: 1, subject: 'Przerwa', body: 'Jutro 2–3', createdAt: new Date().toISOString(), isUnread: true };

describe('AnnouncementCard', () => {
  it('pokazuje temat, treść i znacznik „Nowe" dla nieprzeczytanego', () => {
    render(<MantineProvider><AnnouncementCard announcement={a} /></MantineProvider>);
    expect(screen.getByText('Przerwa')).toBeInTheDocument();
    expect(screen.getByText('Jutro 2–3')).toBeInTheDocument();
    expect(screen.getByText('Nowe')).toBeInTheDocument();
  });
});
