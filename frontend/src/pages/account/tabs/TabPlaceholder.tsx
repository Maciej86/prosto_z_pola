import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Stack, Text, Title } from '@mantine/core';

/**
 * Wspólny szkielet zakładki panelu: tytuł + krótki opis + slot na treść.
 * Bez `children` pokazuje notę „w budowie" — używane w fazie szkieletu, zanim
 * dorobimy logikę danej zakładki.
 */
export const TabPlaceholder = ({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children?: ReactNode;
}) => {
  const { t } = useTranslation();

  return (
    <Stack gap="lg" maw={760}>
      <div>
        <Title order={2} c="forest.9">
          {title}
        </Title>
        <Text c="dimmed" mt={4}>
          {lead}
        </Text>
      </div>

      {children ?? (
        <Card withBorder radius="lg" padding="xl" style={{ borderStyle: 'dashed' }}>
          <Text c="dimmed" ta="center" fz="sm">
            {t('account.comingSoon')}
          </Text>
        </Card>
      )}
    </Stack>
  );
};
