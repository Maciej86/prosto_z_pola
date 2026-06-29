import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { BroadcastRow } from '../BroadcastRow';
import type { Broadcast } from '../../../../types/models';

const b: Broadcast = {
  id: 1, audience: 'farmers', subject: 'Przerwa techniczna', body: 'Jutro 2–3',
  createdAt: new Date().toISOString(), createdByName: 'Admin',
};

const renderRow = (item: Broadcast = b) =>
  render(<MantineProvider><BroadcastRow broadcast={item} busy={false} onDelete={vi.fn()} /></MantineProvider>);

describe('BroadcastRow', () => {
  it('pokazuje temat i plakietkę odbiorców', () => {
    renderRow();
    expect(screen.getByText('Przerwa techniczna')).toBeInTheDocument();
    expect(screen.getByText('Rolnicy')).toBeInTheDocument();
  });
});
