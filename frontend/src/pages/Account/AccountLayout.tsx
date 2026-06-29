import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { AppShell, Burger, Drawer, Group } from '@mantine/core';
import { useAccountLayout } from './useAccountLayout';
import { AccountNav } from './AccountNav';
import { AccountBottomBar } from './AccountBottomBar';
import { Logo } from '../../components/Logo';
import { AccountStatsProvider } from './AccountStatsContext';
import { UnreadMessagesProvider } from './UnreadMessagesContext';
import { AnnouncementsBadgeProvider } from './AnnouncementsBadgeContext';

/**
 * Ramka panelu rolnika (`/konto/*`) na bazie Mantine `AppShell`:
 *  - header: logo po lewej + hamburger po prawej (tylko telefon),
 *  - desktop: nawigacja wbudowana w `AppShell.Navbar` po lewej (stała),
 *  - telefon: navbar schowany; menu otwiera `Drawer` WYSUWANY Z PRAWEJ (pod kciuk),
 *  - main: zawartość aktywnej zakładki (`<Outlet/>`),
 *  - footer: dolny pasek skrótów — TYLKO telefon (na desktopie wysokość 0 + ukryty).
 *
 * Treść nawigacji jest jedna (`AccountNav`) — współdzielona przez navbar i drawer.
 * To sam WIDOK — logika (stan menu, wylogowanie) siedzi w `useAccountLayout`.
 */
export const AccountLayout = () => {
  const { t } = useTranslation();
  const { opened, toggle, close, handleLogout } = useAccountLayout();

  return (
    <AccountStatsProvider>
      <UnreadMessagesProvider>
        <AnnouncementsBadgeProvider>
        <AppShell
        header={{ height: 60 }}
        navbar={{ width: 264, breakpoint: 'sm', collapsed: { mobile: true } }}
        footer={{ height: { base: 64, sm: 0 } }}
        padding="md"
      >
        <AppShell.Header>
          <Group h="100%" px="md" justify="space-between">
            <Logo to="/konto" size={44} />
            <Burger
              opened={opened}
              onClick={toggle}
              hiddenFrom="sm"
              size="sm"
              aria-label={t('account.menu.toggle')}
            />
          </Group>
        </AppShell.Header>

        {/* Desktop: stała nawigacja po lewej */}
        <AppShell.Navbar p="md">
          <AccountNav onLogout={handleLogout} />
        </AppShell.Navbar>

        {/* Telefon: menu wysuwane z PRAWEJ strony */}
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
          <AccountNav onNavigate={close} onLogout={handleLogout} />
        </Drawer>

        <AppShell.Footer hiddenFrom="sm">
          <AccountBottomBar />
        </AppShell.Footer>

        <AppShell.Main>
          <Outlet />
        </AppShell.Main>
        </AppShell>
        </AnnouncementsBadgeProvider>
      </UnreadMessagesProvider>
    </AccountStatsProvider>
  );
};
