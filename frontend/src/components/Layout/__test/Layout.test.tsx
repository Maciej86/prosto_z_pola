import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import '../../../core/i18n';
import { theme } from '../../../core/theme';
import { Layout } from '../Layout';

// Nagłówek pyta o sesję tylko po to, by wybrać cel przycisku „Moje konto”.
vi.mock('../../../core/auth/auth', () => ({ useAuth: () => ({ status: 'anonymous' }) }));

const renderLayout = () => {
  const router = createMemoryRouter([{ path: '/', element: <Layout />, children: [{ index: true, element: <p>treść</p> }] }], {
    initialEntries: ['/'],
  });
  return render(
    <MantineProvider theme={theme}>
      <RouterProvider router={router} />
    </MantineProvider>,
  );
};

describe('Layout — wspólny nagłówek i stopka', () => {
  it('ma rozwijane „O nas” obok dotychczasowych linków', () => {
    renderLayout();
    expect(screen.getByRole('button', { name: /O nas/ })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Oferty' }).length).toBeGreaterThan(0);
  });

  it('stopka linkuje do landingów i dokumentów', () => {
    renderLayout();
    expect(screen.getByRole('link', { name: 'Dla sprzedających' })).toHaveAttribute('href', '/sprzedawaj');
    expect(screen.getByRole('link', { name: 'Regulamin' })).toHaveAttribute('href', '/regulamin');
    expect(screen.getByRole('link', { name: 'Kontakt' })).toHaveAttribute('href', '/kontakt');
  });
});
