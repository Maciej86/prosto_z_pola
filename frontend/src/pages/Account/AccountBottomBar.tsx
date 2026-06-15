import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink, useLocation } from 'react-router-dom';
import { Group, Text, UnstyledButton } from '@mantine/core';
import { accountBottomBarItems, isAccountNavActive } from './nav';

/**
 * Dolny pasek skrótów — renderowany w `AppShell.Footer`, widoczny TYLKO na telefonie
 * (sterowane z `AccountLayout` przez `hiddenFrom="sm"`). Trzy skróty „na już".
 */
export const AccountBottomBar = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  return (
    <Group h="100%" grow gap={0} align="stretch">
      {accountBottomBarItems.map((item) => {
        const active = isAccountNavActive(pathname, item);
        const Icon = item.icon;
        return (
          <UnstyledButton
            key={item.to}
            component={RouterNavLink}
            to={item.to}
            end={item.end}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              color: active
                ? 'var(--mantine-color-tomato-6)'
                : 'var(--mantine-color-forest-9)',
            }}
          >
            <Icon size={20} />
            <Text fz={10} fw={600}>
              {t(item.labelKey as never)}
            </Text>
          </UnstyledButton>
        );
      })}
    </Group>
  );
};
