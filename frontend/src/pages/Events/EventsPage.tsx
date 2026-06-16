import { Trans, useTranslation } from 'react-i18next';
import { Alert, Stack, Text, Title } from '@mantine/core';
import { CalendarDays } from 'lucide-react';

// Publiczna strona Wydarzeń (/wydarzenia) — na razie pusty placeholder.
// Widok bez logiki; lista wydarzeń zostanie podpięta później (osobny hook).
export const EventsPage = () => {
  const { t } = useTranslation();

  return (
    <Stack gap="lg" maw={760}>
      <div>
        <Text c="tomato.7" fw={600} fz="sm">
          {t('events.hero.eyebrow')}
        </Text>
        <Title order={1} c="forest.9" mt={4}>
          <Trans i18nKey="events.hero.titleHtml" components={{ em: <em /> }} />
        </Title>
      </div>

      <Alert color="honey" variant="light" icon={<CalendarDays size={20} />}>
        {t('events.empty')}
      </Alert>
    </Stack>
  );
};
