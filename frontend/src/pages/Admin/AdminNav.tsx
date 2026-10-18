import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink, useLocation } from 'react-router-dom';
import { Badge, Button, Group, NavLink, Stack, Text } from '@mantine/core';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../core/auth/auth';
import { ADMIN_NAV_ITEMS, isAdminNavActive } from './nav';
import { useOpenReports } from './reports/OpenReportsContext';

/**
 * Zawartość nawigacji panelu admina — wspólna dla navbara (desktop) i Drawera (telefon).
 * Pozycje `soon` są nieaktywne z plakietką „wkrótce". `onNavigate` zamyka szufladę na telefonie.
 */
export const AdminNav = ({
  onNavigate,
  onLogout,
}: {
  onNavigate?: () => void;
  onLogout: () => void;
}) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { count: reportsCount } = useOpenReports();

  return (
    <Stack h="100%" gap="md">
      <Stack gap={2}>
        <Text fw={700}>{user?.displayName}</Text>
        <Badge color="forest" variant="light" w="fit-content">
          {t('admin.roleBadge')}
        </Badge>
      </Stack>

      <Stack gap={4} style={{ flex: 1 }}>
        {ADMIN_NAV_ITEMS.map((item, index) => {
          const Icon = item.icon;
          // Nagłówek sekcji nad pierwszą pozycją nowej sekcji (np. „Marketing”).
          const sectionStart = item.section && item.section !== ADMIN_NAV_ITEMS[index - 1]?.section;
          const header = sectionStart ? (
            <Text key={`${item.section}-header`} size="xs" fw={700} tt="uppercase" c="dimmed" mt="sm" mb={2} px="sm" style={{ letterSpacing: '0.08em' }}>
              {t(item.section as never)}
            </Text>
          ) : null;
          if (item.soon) {
            return (
              <Fragment key={item.to}>
              {header}
              <NavLink
                label={
                  <Group justify="space-between" wrap="nowrap">
                    <span>{t(item.labelKey as never)}</span>
                    <Badge size="xs" variant="light" color="gray">
                      {t('admin.soon')}
                    </Badge>
                  </Group>
                }
                leftSection={<Icon size={18} />}
                disabled
                style={{ borderRadius: 10 }}
              />
              </Fragment>
            );
          }
          return (
            <Fragment key={item.to}>
            {header}
            <NavLink
              component={RouterNavLink}
              to={item.to}
              end={item.end}
              label={t(item.labelKey as never)}
              leftSection={<Icon size={18} />}
              rightSection={
                item.to === '/admin/zgloszenia' && reportsCount > 0
                  ? <Badge size="xs" circle color="tomato">{reportsCount}</Badge>
                  : undefined
              }
              active={isAdminNavActive(pathname, item)}
              onClick={onNavigate}
              color="forest"
              variant="light"
              style={{ borderRadius: 10 }}
            />
            </Fragment>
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
        {t('admin.logout')}
      </Button>
    </Stack>
  );
};
