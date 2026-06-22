import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RedirectAdminHome } from '../RedirectAdminHome';

const { useRoleMock } = vi.hoisted(() => ({ useRoleMock: vi.fn() }));
vi.mock('../useRole', () => ({ useRole: useRoleMock }));

const renderAt = () =>
  render(
    <MemoryRouter initialEntries={['/konto']}>
      <Routes>
        <Route path="/konto" element={<RedirectAdminHome><div>KONTO</div></RedirectAdminHome>} />
        <Route path="/admin" element={<div>PANEL</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe('RedirectAdminHome', () => {
  beforeEach(() => useRoleMock.mockReset());

  it('admin → przekierowanie na /admin', () => {
    useRoleMock.mockReturnValue({ isAdmin: true });
    renderAt();
    expect(screen.getByText('PANEL')).toBeInTheDocument();
  });

  it('nie-admin → renderuje dzieci (/konto)', () => {
    useRoleMock.mockReturnValue({ isAdmin: false });
    renderAt();
    expect(screen.getByText('KONTO')).toBeInTheDocument();
  });
});
