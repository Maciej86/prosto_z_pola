import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Burger, Button, Container, Drawer, Group, Menu, Stack, Text, UnstyledButton } from '@mantine/core';
import { ChevronDown } from 'lucide-react';
import { Logo } from '../Logo';
import { Footer } from '../Footer';
import { useAuth } from '../../core/auth/auth';
import { forestModalHeaderStyles } from '../forestModalStyles';
import { useMobileNav } from './useMobileNav';

const navLinkStyle = ({ isActive }: { isActive: boolean }) => ({
  fontWeight: 600,
  fontSize: 14,
  color: isActive ? '#d9482b' : '#21402c',
  textDecoration: 'none',
});

// Podstrony „O nas” (landingi) — rozwijane menu w nagłówku i sekcja w szufladzie mobilnej.
const ABOUT_LINKS = [
  { to: '/o-nas', label: 'nav.aboutHow', hint: 'nav.aboutHowHint' },
  { to: '/kupuj', label: 'nav.aboutBuyers', hint: 'nav.aboutBuyersHint' },
  { to: '/sprzedawaj', label: 'nav.aboutSellers', hint: 'nav.aboutSellersHint' },
] as const;

const drawerLinkStyle = { fontWeight: 600, fontSize: 18, color: '#21402c', textDecoration: 'none' } as const;

// Layout = wspólna ramka (nagłówek + nawigacja) dla stron publicznych.
// Treść stron wchodzi przez <Outlet/>.
export const Layout = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  // Zalogowany → panel konta; w przeciwnym razie (anonim / trwa bootstrap) → logowanie.
  const { status } = useAuth();
  const accountTarget = status === 'authenticated' ? '/konto' : '/logowanie';
  const mobileNav = useMobileNav();
  const aboutActive = ABOUT_LINKS.some((l) => pathname === l.to);

  return (
    <>
      <Box
        component="header"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 50,
          background: 'rgba(244,239,227,0.82)',
          backdropFilter: 'blur(14px)',
          borderBottom: '1px solid #D9CFB8',
        }}
      >
        <Container size="xl" py="sm">
          <Group justify="space-between">
            <Logo to="/" size={34} />

            <Group gap="lg" visibleFrom="sm">
              <NavLink to="/" style={navLinkStyle} end>
                {t('nav.offers')}
              </NavLink>
              <NavLink to="/wydarzenia" style={navLinkStyle}>
                {t('nav.events')}
              </NavLink>
              <NavLink to="/ulubione" style={navLinkStyle}>
                {t('nav.favorites')}
              </NavLink>
              <Menu trigger="click-hover" openDelay={60} closeDelay={160} position="bottom" offset={10} radius="lg" shadow="md" width={290}>
                <Menu.Target>
                  <UnstyledButton
                    style={{
                      ...navLinkStyle({ isActive: aboutActive }),
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {t('nav.about')}
                    <ChevronDown size={14} />
                  </UnstyledButton>
                </Menu.Target>
                <Menu.Dropdown style={{ background: '#fbf8f0', borderColor: '#d9cfb8' }}>
                  {ABOUT_LINKS.map((l) => (
                    <Menu.Item key={l.to} component={Link} to={l.to}>
                      <Text fw={600} c={pathname === l.to ? 'tomato.6' : 'forest.9'} size="sm">
                        {t(l.label)}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {t(l.hint)}
                      </Text>
                    </Menu.Item>
                  ))}
                </Menu.Dropdown>
              </Menu>
            </Group>

            <Group gap="sm">
              <Button component={NavLink} to={accountTarget} color="forest" radius="xl">
                {t('nav.account')}
              </Button>
              <Burger
                hiddenFrom="sm"
                size="sm"
                opened={mobileNav.opened}
                onClick={mobileNav.toggle}
                aria-label={t('nav.menu')}
              />
            </Group>
          </Group>
        </Container>
      </Box>

      <Drawer
        opened={mobileNav.opened}
        onClose={mobileNav.close}
        position="right"
        size="xs"
        title={t('brand.name')}
        hiddenFrom="sm"
        styles={{ ...forestModalHeaderStyles, content: { background: '#fbf8f0' } }}
      >
        <Stack gap="lg" mt="xs">
          <NavLink to="/" style={drawerLinkStyle} end>
            {t('nav.offers')}
          </NavLink>
          <NavLink to="/wydarzenia" style={drawerLinkStyle}>
            {t('nav.events')}
          </NavLink>
          <NavLink to="/ulubione" style={drawerLinkStyle}>
            {t('nav.favorites')}
          </NavLink>
          <Text size="xs" fw={700} tt="uppercase" c="#6f8c5a" style={{ letterSpacing: '0.14em' }}>
            {t('nav.about')}
          </Text>
          {ABOUT_LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} style={drawerLinkStyle}>
              {t(l.label)}
            </NavLink>
          ))}
        </Stack>
      </Drawer>

      <Container size="xl" py="xl">
        <Outlet />
      </Container>

      <Container size="xl">
        <Footer />
      </Container>
    </>
  );
};
