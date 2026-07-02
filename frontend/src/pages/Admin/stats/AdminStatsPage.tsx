import { useTranslation } from 'react-i18next';
import { Center, Loader, SegmentedControl, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { StatBlock } from './StatBlock';
import { TrendChart } from './TrendChart';
import { useAdminStats } from './useAdminStats';
import type { StatsPeriod } from '../../../types/models';

/** Strona statystyk panelu admina: karty „stan teraz" + 4 wykresy trendów. */
export const AdminStatsPage = () => {
  const { t } = useTranslation();
  const s = useAdminStats();

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>{t('admin.stats.title')}</Title>
        <Text c="dimmed">{t('admin.stats.lead')}</Text>
      </div>

      {/* --- Stan teraz --- */}
      {s.errorSummary ? (
        <Text c="red">{t('admin.stats.error')}</Text>
      ) : s.loadingSummary || !s.summary ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          <StatBlock title={t('admin.stats.blocks.users')} items={[
            { label: t('admin.stats.users.farmer'), value: s.summary.users.farmer },
            { label: t('admin.stats.users.customer'), value: s.summary.users.customer },
            { label: t('admin.stats.users.admin'), value: s.summary.users.admin },
            { label: t('admin.stats.users.blocked'), value: s.summary.users.blocked },
          ]} />
          <StatBlock title={t('admin.stats.blocks.offers')} items={[
            { label: t('admin.stats.offers.draft'), value: s.summary.offers.draft },
            { label: t('admin.stats.offers.scheduled'), value: s.summary.offers.scheduled },
            { label: t('admin.stats.offers.active'), value: s.summary.offers.active },
            { label: t('admin.stats.offers.archived'), value: s.summary.offers.archived },
            { label: t('admin.stats.offers.finished'), value: s.summary.offers.finished },
          ]} />
          <StatBlock title={t('admin.stats.blocks.reservations')} items={[
            { label: t('admin.stats.reservations.pending'), value: s.summary.reservations.pending },
            { label: t('admin.stats.reservations.confirmed'), value: s.summary.reservations.confirmed },
            { label: t('admin.stats.reservations.rejected'), value: s.summary.reservations.rejected },
            { label: t('admin.stats.reservations.cancelled'), value: s.summary.reservations.cancelled },
            { label: t('admin.stats.reservations.fulfilled'), value: s.summary.reservations.fulfilled },
          ]} />
          <StatBlock title={t('admin.stats.blocks.events')} items={[
            { label: t('admin.stats.events.upcoming'), value: s.summary.events.upcoming },
            { label: t('admin.stats.events.past'), value: s.summary.events.past },
            { label: t('admin.stats.events.hidden'), value: s.summary.events.hidden },
          ]} />
          <StatBlock title={t('admin.stats.blocks.reviews')} items={[
            { label: t('admin.stats.reviews.up'), value: s.summary.reviews.up },
            { label: t('admin.stats.reviews.down'), value: s.summary.reviews.down },
            { label: t('admin.stats.reviews.hidden'), value: s.summary.reviews.hidden },
          ]} />
          <StatBlock title={t('admin.stats.blocks.reports')} items={[
            { label: t('admin.stats.reports.open'), value: s.summary.reports.open },
          ]} />
        </SimpleGrid>
      )}

      {/* --- Trendy --- */}
      <SegmentedControl
        value={String(s.period)}
        onChange={(v) => s.setPeriod(Number(v) as StatsPeriod)}
        data={[
          { value: '7', label: t('admin.stats.period.d7') },
          { value: '30', label: t('admin.stats.period.d30') },
          { value: '90', label: t('admin.stats.period.d90') },
        ]}
        w="fit-content"
      />

      {s.errorTrends ? (
        <Text c="red">{t('admin.stats.error')}</Text>
      ) : s.loadingTrends || !s.trends ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : (
        <SimpleGrid cols={{ base: 1, lg: 2 }}>
          <TrendChart
            title={t('admin.stats.trends.registrations')}
            data={s.trends.registrations}
            series={[
              { name: 'farmer', label: t('admin.stats.trends.farmer'), color: 'teal.6' },
              { name: 'customer', label: t('admin.stats.trends.customer'), color: 'orange.6' },
            ]}
          />
          <TrendChart
            title={t('admin.stats.trends.offers')}
            data={s.trends.offers}
            series={[{ name: 'value', label: t('admin.stats.trends.count'), color: 'teal.6' }]}
          />
          <TrendChart
            title={t('admin.stats.trends.reservations')}
            data={s.trends.reservations}
            series={[{ name: 'value', label: t('admin.stats.trends.count'), color: 'grape.6' }]}
          />
          <TrendChart
            title={t('admin.stats.trends.events')}
            data={s.trends.events}
            series={[{ name: 'value', label: t('admin.stats.trends.count'), color: 'blue.6' }]}
          />
        </SimpleGrid>
      )}
    </Stack>
  );
};
