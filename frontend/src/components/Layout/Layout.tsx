import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Button, Container, Group } from '@mantine/core';
import { Logo } from '../Logo';
import { Footer } from '../Footer';
import { useAuth } from '../../core/auth/auth';

const navLinkStyle = ({ isActive }: { isActive: boolean }) => ({
  fontWeight: 600,
  fontSize: 14,
  color: isActive ? '#d9482b' : '#21402c',
  textDecoration: 'none',
});

// Layout = wspólna ramka (nagłówek + nawigacja) dla stron publicznych.
// Treść stron wchodzi przez <Outlet/>.
export const Layout = () => {
  const { t } = useTranslation();
  // Zalogowany → panel konta; w przeciwnym razie (anonim / trwa bootstrap) → logowanie.
  const { status } = useAuth();
  const accountTarget = status === 'authenticated' ? '/konto' : '/logowanie';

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
            </Group>

            <Button component={NavLink} to={accountTarget} color="forest" radius="xl">
              {t('nav.account')}
            </Button>
          </Group>
        </Container>
      </Box>

      <Container size="xl" py="xl">
        <Outlet />
      </Container>

      <Container size="xl">
        <Footer />
      </Container>
    </>
  );
};
