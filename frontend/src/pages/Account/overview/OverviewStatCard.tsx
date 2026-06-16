import { Card, Group, Skeleton, Stack, Text, ThemeIcon } from '@mantine/core';
import type { LucideIcon } from 'lucide-react';

interface OverviewStatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string | null;
  loading?: boolean;
}

/**
 * Boks statystyki na pulpicie rolnika. Układ: ikona (w miękkim kółku) + tytuł u góry,
 * pod spodem DUŻA, wyśrodkowana wartość (serif Fraunces — spójnie z nagłówkami ofert),
 * opcjonalny podpis (np. 👍/👎). W trakcie ładowania zamiast wartości animowany szkielet,
 * żeby nie mignąć „0" zanim statystyki dojadą.
 */
export const OverviewStatCard = ({
  icon: Icon,
  label,
  value,
  sub,
  loading = false,
}: OverviewStatCardProps) => (
  <Card withBorder radius="lg" padding="lg">
    <Stack gap="sm" align="center">
      <Group gap="xs" wrap="nowrap" justify="center">
        <ThemeIcon variant="light" color="forest" radius="xl" size={34}>
          <Icon size={18} />
        </ThemeIcon>
        <Text fz="sm" fw={500} c="dimmed">
          {label}
        </Text>
      </Group>

      {loading ? (
        <Skeleton height={42} width={84} radius="sm" my={2} />
      ) : (
        <Text ff="'Fraunces', Georgia, serif" fz={42} fw={600} lh={1.1} c="forest.9" ta="center">
          {value}
        </Text>
      )}

      {sub != null &&
        (loading ? (
          <Skeleton height={14} width={108} radius="sm" />
        ) : (
          <Text fz="sm" c="dimmed" ta="center">
            {sub}
          </Text>
        ))}
    </Stack>
  </Card>
);
