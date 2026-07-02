import { Group, Paper, Stack, Text, Title } from '@mantine/core';

export interface StatItem { label: string; value: number }

/** Blok kart liczbowych: tytuł + lista „etykieta → liczba". Czysta prezentacja. */
export const StatBlock = ({ title, items }: { title: string; items: StatItem[] }) => (
  <Paper withBorder radius="md" p="md">
    <Title order={4} mb="sm">{title}</Title>
    <Group gap="xl" wrap="wrap">
      {items.map((it) => (
        <Stack key={it.label} gap={2} align="center">
          <Text fw={700} fz="xl">{it.value}</Text>
          <Text c="dimmed" fz="sm">{it.label}</Text>
        </Stack>
      ))}
    </Group>
  </Paper>
);
