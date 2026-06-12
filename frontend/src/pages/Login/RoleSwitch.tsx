import { Group, SegmentedControl } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ShoppingBasket, Wheat } from 'lucide-react';
import classes from './Auth.module.css';

export type Role = 'farmer' | 'customer';

/** Przełącznik roli (Rolnik / Klient) — wspólny dla logowania i rejestracji. */
export const RoleSwitch = ({
  value,
  onChange,
  disabled,
}: {
  value: Role;
  onChange: (value: Role) => void;
  disabled?: boolean;
}) => {
  const { t } = useTranslation();

  return (
  <SegmentedControl
    fullWidth
    radius="xl"
    size="lg"
    color="forest" // aktywny wskaźnik = leśna zieleń (jak w makiecie)
    disabled={disabled}
    value={value}
    onChange={(v) => onChange(v as Role)}
    classNames={{ label: classes.roleLabel }}
    styles={{
      root: {
        backgroundColor: '#ece4d2', // paper-2
        border: '1px solid #d9cfb8', // line
        padding: 5,
        // kolor aktywnej etykiety (na zielonym wskaźniku) → kremowy
        ['--sc-label-color' as string]: '#fbf8f0',
      },
      label: {
        fontWeight: 600,
        fontSize: '1rem',
        padding: '0.7rem 1rem',
      },
    }}
    data={[
      {
        value: 'farmer',
        label: (
          <Group gap={8} justify="center" wrap="nowrap">
            <Wheat size={18} />
            <span>{t('login.roles.farmer')}</span>
          </Group>
        ),
      },
      {
        value: 'customer',
        label: (
          <Group gap={8} justify="center" wrap="nowrap">
            <ShoppingBasket size={18} />
            <span>{t('login.roles.customer')}</span>
          </Group>
        ),
      },
    ]}
    />
  );
};
