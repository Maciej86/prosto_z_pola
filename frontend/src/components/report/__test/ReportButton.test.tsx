import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { MemoryRouter } from 'react-router-dom';
import '../../../core/i18n';
import { ReportButton } from '../ReportButton';

// Konfigurowalny mock auth — testy pokrywają różne role / brak zalogowania.
let mockUser: { id: number; role: string } | null = { id: 7, role: 'customer' };
vi.mock('../../../core/auth/auth', () => ({ useAuth: () => ({ user: mockUser }) }));

const renderBtn = (props: { contentType: 'offer'; contentId: number; ownerId: number | null }) =>
  render(<MantineProvider><MemoryRouter><ReportButton {...props} /></MemoryRouter></MantineProvider>);

describe('ReportButton', () => {
  beforeEach(() => { mockUser = { id: 7, role: 'customer' }; });

  it('pokazuje „Zgłoś" gdy user nie jest właścicielem', () => {
    renderBtn({ contentType: 'offer', contentId: 1, ownerId: 99 });
    expect(screen.getByText('Zgłoś')).toBeInTheDocument();
  });
  it('ukrywa przycisk gdy user jest właścicielem', () => {
    renderBtn({ contentType: 'offer', contentId: 1, ownerId: 7 });
    expect(screen.queryByText('Zgłoś')).toBeNull();
  });
  it('ukrywa przycisk dla admina (nawet gdy nie jest właścicielem)', () => {
    mockUser = { id: 7, role: 'admin' };
    renderBtn({ contentType: 'offer', contentId: 1, ownerId: 99 });
    expect(screen.queryByText('Zgłoś')).toBeNull();
  });
  it('pokazuje „Zgłoś" gdy właściciel usunął konto (ownerId null)', () => {
    renderBtn({ contentType: 'offer', contentId: 1, ownerId: null });
    expect(screen.getByText('Zgłoś')).toBeInTheDocument();
  });
});
