import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { AppShell, Burger, Drawer, Group } from '@mantine/core';
import { useAdminLayout } from './useAdminLayout';
import { AdminNav } from './AdminNav';
import { AdminBottomBar } from './AdminBottomBar';
import { OpenReportsProvider } from './reports/OpenReportsContext';
import { Logo } from '../../components/Logo';

/**
 * Ramka panelu administratora (`/admin/*`) na bazie Mantine `AppShell` — osobna od
 * panelu rolnika (konto systemowe ≠ konto użytkownika). Układ jak w panelu rolnika:
 * header (logo + hamburger na telefonie), navbar na desktopie, Drawer z prawej na
 * telefonie, dolny pasek tylko na telefonie. To sam WIDOK — logika w `useAdminLayout`.
 */
export const AdminLayout = () => {
  const { t } = useTranslation();
  const { opened, toggle, close, handleLogout } = useAdminLayout();

  return (
    <OpenReportsProvider>
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: 264, breakpoint: 'sm', collapsed: { mobile: true } }}
      footer={{ height: { base: 64, sm: 0 } }}
      padding="md"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          {/* Logo = wyjście z panelu na publiczny katalog ofert (strona główna). */}
          <Logo to="/" size={44} />
          <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label={t('admin.openMenu')} />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="md">
        <AdminNav onLogout={handleLogout} />
      </AppShell.Navbar>

      <Drawer
        opened={opened}
        onClose={close}
        position="right"
        size="75%"
        padding="md"
        title={<Logo size={36} />}
        hiddenFrom="sm"
        styles={{
          content: { display: 'flex', flexDirection: 'column' },
          body: { flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 },
        }}
      >
        <AdminNav onNavigate={close} onLogout={handleLogout} />
      </Drawer>

      <AppShell.Footer hiddenFrom="sm">
        <AdminBottomBar />
      </AppShell.Footer>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
    </OpenReportsProvider>
  );
};
