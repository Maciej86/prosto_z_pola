import { LineChart } from '@mantine/charts';
import { Paper, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';

/** Seria wykresu: `name` MUSI być kluczem rekordu danych `T` (kontrola w czasie kompilacji). */
export interface TrendSeries<T> { name: Extract<keyof T, string>; label: string; color: string }

/**
 * Jeden wykres liniowy trendu. `data` to tablica rekordów z polem `date` + seriami.
 * Generyk `T` wiąże `series[].name` z kluczami danych, więc literówka/zmiana nazwy pola
 * (np. `value`→`count`) jest błędem kompilacji zamiast cichej płaskiej linii w produkcji.
 * Rzut przy `LineChart` jest jednorazowy — Mantine przyjmuje `Record<string, unknown>[]`,
 * a nasze typy (TrendPoint/RegistrationTrendPoint) to interfejsy bez sygnatury indeksu.
 */
export const TrendChart = <T extends { date: string }>({
  title, data, series,
}: { title: string; data: readonly T[]; series: TrendSeries<T>[] }) => {
  const { t } = useTranslation();
  return (
    <Paper withBorder radius="md" p="md">
      <Title order={5} mb="xs">{title}</Title>
      {data.length === 0 ? (
        <Text c="dimmed" fz="sm">{t('admin.stats.noData')}</Text>
      ) : (
        <LineChart
          h={220}
          data={data as unknown as Record<string, unknown>[]}
          dataKey="date"
          series={series}
          curveType="monotone"
          withDots={false}
          tickLine="x"
          gridAxis="xy"
        />
      )}
    </Paper>
  );
};
