import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink, useLocation } from 'react-router-dom';
import { Badge, Button, NavLink, Stack } from '@mantine/core';
import { LogOut } from 'lucide-react';
import { AccountProfileHeader } from './AccountProfileHeader';
import { getAccountNavItems, isAccountNavActive } from './nav';
import { useRole } from '../../core/auth/useRole';
import { useUnreadMessages } from './UnreadMessagesContext';
import { useAnnouncementsBadge } from './AnnouncementsBadgeContext';

/**
 * Zawartość nawigacji panelu — WSPÓLNA dla dwóch miejsc:
 *  - desktop: wbudowany `AppShell.Navbar` po lewej,
 *  - telefon: `Drawer` wysuwany z prawej (po kliknięciu w hamburger).
 *
 * `onNavigate` wołamy po kliknięciu pozycji — na telefonie zamyka szufladę.
 */
export const AccountNav = ({
  onNavigate,
  onLogout,
}: {
  onNavigate?: () => void;
  onLogout: () => void;
}) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { role } = useRole();
  const navItems = getAccountNavItems(role);
  const { count: unread } = useUnreadMessages();
  const { count: announcements } = useAnnouncementsBadge();

  return (
    <Stack h="100%" gap="md">
      <AccountProfileHeader />

      <Stack gap={4} style={{ flex: 1 }}>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              component={RouterNavLink}
              to={item.to}
              end={item.end}
              label={t(item.labelKey as never)}
              leftSection={<Icon size={18} />}
              rightSection={
                item.to === '/konto/wiadomosci' && unread > 0 ? (
                  <Badge size="sm" circle color="tomato">
                    {unread > 99 ? '99+' : unread}
                  </Badge>
                ) : item.to === '/konto/ogloszenia' && announcements > 0 ? (
                  <Badge size="sm" circle color="tomato">
                    {announcements > 99 ? '99+' : announcements}
                  </Badge>
                ) : undefined
              }
              active={isAccountNavActive(pathname, item)}
              onClick={onNavigate}
              color="tomato"
              variant="light"
              style={{ borderRadius: 10 }}
            />
          );
        })}
      </Stack>

      <Button
        variant="subtle"
        color="forest"
        fullWidth
        justify="flex-start"
        leftSection={<LogOut size={18} />}
        onClick={onLogout}
      >
        {t('account.logout')}
      </Button>
    </Stack>
  );
};
