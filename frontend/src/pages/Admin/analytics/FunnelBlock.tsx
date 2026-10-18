import { Group, Paper, Progress, Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { FunnelStep } from './useAdminAnalytics';

/** Lejek odwiedzin: każdy krok jako pasek z liczbą i % od wejść na landing. */
export const FunnelBlock = ({ steps }: { steps: FunnelStep[] }) => {
  const { t } = useTranslation();
  return (
    <Paper withBorder radius="md" p="md">
      <Title order={5}>{t('admin.analytics.funnel.title')}</Title>
      <Text c="dimmed" fz="xs" mb="sm">{t('admin.analytics.funnel.hint')}</Text>
      <Stack gap="sm">
        {steps.map((s) => (
          <div key={s.key}>
            <Group justify="space-between" mb={4}>
              <Text fz="sm">{t(`admin.analytics.funnel.${s.key}`)}</Text>
              <Text fz="sm" fw={700}>
                {s.value} <Text span c="dimmed" fz="xs">({s.percent}%)</Text>
              </Text>
            </Group>
            <Progress value={s.percent} color="forest" radius="xl" aria-label={t(`admin.analytics.funnel.${s.key}`)} />
          </div>
        ))}
      </Stack>
    </Paper>
  );
};
