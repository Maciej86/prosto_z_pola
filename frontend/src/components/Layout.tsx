import { NavLink, Outlet } from 'react-router-dom';
import { Box, Button, Container, Group, Text } from '@mantine/core';

const navLinkStyle = ({ isActive }: { isActive: boolean }) => ({
  fontWeight: 600,
  fontSize: 14,
  color: isActive ? '#d9482b' : '#21402c',
  textDecoration: 'none',
});

// Layout = wspólna ramka (nagłówek + nawigacja) dla stron publicznych.
// Treść stron wchodzi przez <Outlet/>.
export const Layout = () => {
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
        <Container size="lg" py="sm">
          <Group justify="space-between">
            <Group gap="xs">
              <Box
                style={{
                  width: 34,
                  height: 34,
                  display: 'grid',
                  placeItems: 'center',
                  background: '#21402c',
                  color: '#E0A219',
                  borderRadius: '50% 50% 50% 4px',
                  transform: 'rotate(-6deg)',
                }}
              >
                ✿
              </Box>
              <Text ff="'Fraunces', serif" fw={600} fz="lg" c="forest.9">
                Prosto z Pola
              </Text>
            </Group>

            <Group gap="lg" visibleFrom="sm">
              <NavLink to="/" style={navLinkStyle} end>
                Przeglądaj
              </NavLink>
              <NavLink to="/dodaj" style={navLinkStyle}>
                Dodaj ofertę
              </NavLink>
            </Group>

            <Button component={NavLink} to="/logowanie" color="forest" radius="xl">
              Moje konto
            </Button>
          </Group>
        </Container>
      </Box>

      <Container size="lg" py="xl">
        <Outlet />
      </Container>
    </>
  );
};
