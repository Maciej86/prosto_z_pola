import { useTranslation } from 'react-i18next';
import { Center, Code, Loader, SegmentedControl, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { StatBlock } from '../stats/StatBlock';
import { TrendChart } from '../stats/TrendChart';
import { FunnelBlock } from './FunnelBlock';
import { ReportTable } from './ReportTable';
import { useAdminAnalytics } from './useAdminAnalytics';
import type {
  AnalyticsCampaignRow,
  AnalyticsCountRow,
  AnalyticsEventRow,
  AnalyticsPathRow,
  StatsPeriod,
} from '../../../types/models';

/** Strona analityki zdarzeń (track()): ruch dzienny, lejek, kampanie UTM, zdarzenia, źródła. */
export const AdminAnalyticsPage = () => {
  const { t } = useTranslation();
  const a = useAdminAnalytics();
  const r = a.report;
  const empty = t('admin.analytics.empty');
  const dash = (v: string | null) => v ?? '—';

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>{t('admin.analytics.title')}</Title>
        <Text c="dimmed">{t('admin.analytics.lead')}</Text>
        <Text c="dimmed" fz="sm" mt={4}>{t('admin.analytics.privacy')}</Text>
      </div>

      <SegmentedControl
        value={String(a.period)}
        onChange={(v) => a.setPeriod(Number(v) as StatsPeriod)}
        data={[
          { value: '7', label: t('admin.stats.period.d7') },
          { value: '30', label: t('admin.stats.period.d30') },
          { value: '90', label: t('admin.stats.period.d90') },
        ]}
        w="fit-content"
      />

      {a.error ? (
        <Text c="red">{t('admin.analytics.error')}</Text>
      ) : a.loading || !r ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, lg: 2 }}>
            <StatBlock
              title={t('admin.analytics.totals.title')}
              items={[
                { label: t('admin.analytics.totals.visits'), value: r.totals.visits },
                { label: t('admin.analytics.totals.views'), value: r.totals.views },
                { label: t('admin.analytics.totals.events'), value: r.totals.events },
              ]}
            />
            <FunnelBlock steps={a.funnel} />
          </SimpleGrid>

          <TrendChart
            title={t('admin.analytics.daily.title')}
            data={r.daily}
            series={[
              { name: 'visitors', label: t('admin.analytics.daily.visitors'), color: 'forest.6' },
              { name: 'views', label: t('admin.analytics.daily.views'), color: 'orange.6' },
            ]}
          />

          <ReportTable<AnalyticsCampaignRow>
            title={t('admin.analytics.campaigns.title')}
            hint={t('admin.analytics.campaigns.hint')}
            rows={r.campaigns}
            rowKey={(c) => `${c.source}|${c.medium}|${c.campaign}`}
            empty={t('admin.analytics.campaigns.empty')}
            columns={[
              { key: 'source', label: t('admin.analytics.campaigns.source'), render: (c) => dash(c.source) },
              { key: 'medium', label: t('admin.analytics.campaigns.medium'), render: (c) => dash(c.medium) },
              { key: 'campaign', label: t('admin.analytics.campaigns.campaign'), render: (c) => dash(c.campaign) },
              { key: 'visits', label: t('admin.analytics.cols.visits'), render: (c) => c.visits, numeric: true },
              { key: 'cta', label: t('admin.analytics.campaigns.cta'), render: (c) => c.ctaVisits, numeric: true },
              { key: 'regs', label: t('admin.analytics.campaigns.registrations'), render: (c) => c.registrations, numeric: true },
            ]}
          />

          <SimpleGrid cols={{ base: 1, lg: 2 }}>
            <ReportTable<AnalyticsEventRow>
              title={t('admin.analytics.events.title')}
              rows={r.events}
              rowKey={(e) => e.event}
              empty={empty}
              columns={[
                {
                  key: 'event',
                  label: t('admin.analytics.events.name'),
                  render: (e) => (
                    <>
                      {t(`admin.analytics.eventNames.${e.event}` as never, { defaultValue: e.event })}{' '}
                      <Code fz="xs">{e.event}</Code>
                    </>
                  ),
                },
                { key: 'count', label: t('admin.analytics.cols.count'), render: (e) => e.count, numeric: true },
                { key: 'visits', label: t('admin.analytics.cols.visits'), render: (e) => e.visits, numeric: true },
              ]}
            />
            <ReportTable<AnalyticsPathRow>
              title={t('admin.analytics.paths.title')}
              rows={r.paths}
              rowKey={(p) => p.path}
              empty={empty}
              columns={[
                { key: 'path', label: t('admin.analytics.paths.path'), render: (p) => <Code>{p.path}</Code> },
                { key: 'views', label: t('admin.analytics.cols.views'), render: (p) => p.views, numeric: true },
                { key: 'visits', label: t('admin.analytics.cols.visits'), render: (p) => p.visits, numeric: true },
              ]}
            />
            <ReportTable<AnalyticsCountRow>
              title={t('admin.analytics.referrers.title')}
              hint={t('admin.analytics.referrers.hint')}
              rows={r.referrers}
              rowKey={(x) => x.key}
              empty={empty}
              columns={[
                { key: 'host', label: t('admin.analytics.referrers.host'), render: (x) => x.key },
                { key: 'visits', label: t('admin.analytics.cols.visits'), render: (x) => x.visits, numeric: true },
              ]}
            />
            <ReportTable<AnalyticsCountRow>
              title={t('admin.analytics.devices.title')}
              rows={r.devices}
              rowKey={(x) => x.key}
              empty={empty}
              columns={[
                {
                  key: 'device',
                  label: t('admin.analytics.devices.device'),
                  render: (x) => t(`admin.analytics.devices.${x.key}` as never, { defaultValue: x.key }),
                },
                { key: 'visits', label: t('admin.analytics.cols.visits'), render: (x) => x.visits, numeric: true },
              ]}
            />
          </SimpleGrid>
        </>
      )}
    </Stack>
  );
};
