import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { MemoryRouter } from 'react-router-dom';
import '../../../../core/i18n';
import { ReportGroupRow } from '../ReportGroupRow';
import type { ReportGroup } from '../../../../types/models';

const grp: ReportGroup = {
  contentType: 'offer', contentId: 5, count: 3, openCount: 3,
  reasons: { spam: 1, fraud: 2, offensive: 0, misleading: 0, other: 0 },
  latestAt: new Date().toISOString(), title: 'Marchew', ownerName: 'Rolnik', isModerated: false,
};

const renderRow = (g: ReportGroup = grp) =>
  render(<MantineProvider><MemoryRouter>
    <ReportGroupRow group={g} resolvingStatus={null} disabled={false} onResolve={vi.fn()} onDismiss={vi.fn()} />
  </MemoryRouter></MantineProvider>);

describe('ReportGroupRow', () => {
  it('pokazuje tytuł treści i licznik zgłoszeń', () => {
    renderRow();
    expect(screen.getByText('Marchew')).toBeInTheDocument();
    expect(screen.getByText(/3/)).toBeInTheDocument();
  });
  it('pokazuje „Treść niedostępna" gdy title null', () => {
    renderRow({ ...grp, title: null });
    expect(screen.getByText('Treść niedostępna')).toBeInTheDocument();
  });
});
