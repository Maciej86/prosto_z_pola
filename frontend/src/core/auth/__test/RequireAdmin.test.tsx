import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RequireAdmin } from '../RequireAdmin';

const { useRoleMock } = vi.hoisted(() => ({ useRoleMock: vi.fn() }));
vi.mock('../useRole', () => ({ useRole: useRoleMock }));

const renderAt = () =>
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<RequireAdmin><div>PANEL</div></RequireAdmin>} />
        <Route path="/konto" element={<div>KONTO</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe('RequireAdmin', () => {
  beforeEach(() => useRoleMock.mockReset());

  it('admin → renderuje dzieci', () => {
    useRoleMock.mockReturnValue({ isAdmin: true });
    renderAt();
    expect(screen.getByText('PANEL')).toBeInTheDocument();
  });

  it('nie-admin → przekierowanie na /konto', () => {
    useRoleMock.mockReturnValue({ isAdmin: false });
    renderAt();
    expect(screen.getByText('KONTO')).toBeInTheDocument();
  });
});
