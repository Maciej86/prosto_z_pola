import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge, Box, Button, Center, Group, Loader, Paper, Select, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { ReportGroupRow } from './ReportGroupRow';
import { useAdminReports } from './useAdminReports';
import { useReportActions } from './useReportActions';
import { useOpenReports } from './OpenReportsContext';
import { ModerationActionModal } from '../moderation/ModerationActionModal';
import type { ModerationItem } from '../moderation/ModerationActionModal';
import {
  hideOffer, restoreOffer, adminDeleteOffer,
  hideEventAdmin, restoreEventAdmin, adminDeleteEvent,
  hideReview, restoreReview, adminDeleteReviews,
} from '../../../api/moderation';
import { ApiError } from '../../../api/client';
import { useTk } from '../../../core/i18n/useTk';
import { formatDate } from '../../../core/format/datetime';
import type { ReportGroup, ReportItem } from '../../../types/models';

type StatusFilter = 'open' | 'resolved' | 'dismissed' | 'all';
type ActionKind = 'hide' | 'restore' | 'remove';

interface PendingMod {
  kind: ActionKind;
  group: ReportGroup;
}

/** Strona kolejki zgłoszeń: grupy + filtr statusu + paginacja + rozwijanie + akcje moderacyjne inline. */
export const AdminReportsPage = () => {
  const { t } = useTranslation();
  const { tk } = useTk();
  const reports = useAdminReports();
  const { refresh: refreshBadge } = useOpenReports();
  // Przeładowanie listy + odświeżenie plakietki nawigacji (jedno źródło licznika otwartych).
  const reloadAll = () => { reports.reload(); refreshBadge(); };
  const actions = useReportActions(reloadAll);

  // --- Stan modala akcji moderacyjnej ---
  const [pendingMod, setPendingMod] = useState<PendingMod | null>(null);
  const [modSubmitting, setModSubmitting] = useState(false);
  const [modBusyKey, setModBusyKey] = useState<string | null>(null);

  // --- Stan rozwijania grup: key → ReportItem[] (brak klucza = zwinięte) ---
  const [expandedItems, setExpandedItems] = useState<Record<string, ReportItem[]>>({});
  const [expandLoading, setExpandLoading] = useState<Record<string, boolean>>({});

  const initialLoading = reports.loading && reports.items.length === 0;
  // Loader (z ukryciem listy) na pierwszym ładowaniu ORAZ przy przełączaniu filtra statusu.
  const showLoader = initialLoading || reports.switching;

  const keyOf = (g: Pick<ReportGroup, 'contentType' | 'contentId'>) =>
    `${g.contentType}:${g.contentId}`;

  const handleToggleExpand = async (g: ReportGroup) => {
    const key = keyOf(g);
    if (expandedItems[key] !== undefined) {
      setExpandedItems((prev) => { const next = { ...prev }; delete next[key]; return next; });
      return;
    }
    setExpandLoading((prev) => ({ ...prev, [key]: true }));
    try {
      const items = await actions.expand(g);
      setExpandedItems((prev) => ({ ...prev, [key]: items }));
    } catch {
      notifications.show({ color: 'red', message: t('api.server.error' as never) });
    } finally {
      setExpandLoading((prev) => { const next = { ...prev }; delete next[key]; return next; });
    }
  };

  const handleModConfirm = async (reason: string) => {
    if (!pendingMod) return;
    const { kind, group } = pendingMod;
    const key = keyOf(group);
    setModSubmitting(true);
    setModBusyKey(key);
    try {
      if (group.contentType === 'offer') {
        if (kind === 'hide') await hideOffer(group.contentId, reason);
        else if (kind === 'restore') await restoreOffer(group.contentId, reason);
        else await adminDeleteOffer(group.contentId, reason);
      } else if (group.contentType === 'event') {
        if (kind === 'hide') await hideEventAdmin(group.contentId, reason);
        else if (kind === 'restore') await restoreEventAdmin(group.contentId, reason);
        else await adminDeleteEvent(group.contentId, reason);
      } else {
        // review
        if (kind === 'hide') await hideReview(group.contentId, reason);
        else if (kind === 'restore') await restoreReview(group.contentId);
        else await adminDeleteReviews([group.contentId]);
      }
      const msgKey = kind === 'hide' ? 'api.moderation.hidden' : kind === 'restore' ? 'api.moderation.restored' : 'api.moderation.deleted';
      notifications.show({ color: 'green', message: t(msgKey as never) });
      reloadAll();
      setPendingMod(null);
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setModSubmitting(false);
      setModBusyKey(null);
    }
  };

  const modItem: ModerationItem | null = pendingMod
    ? {
        id: pendingMod.group.contentId,
        title: pendingMod.group.title ?? t('admin.reports.contentUnavailable'),
        ownerName: pendingMod.group.ownerName,
      }
    : null;

  const statusData: { value: StatusFilter; label: string }[] = [
    { value: 'open', label: t('admin.reports.status.open') },
    { value: 'resolved', label: t('admin.reports.status.resolved') },
    { value: 'dismissed', label: t('admin.reports.status.dismissed') },
    { value: 'all', label: t('admin.reports.status.all') },
  ];

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.reports.title')}</Title>
        <Text c="dimmed">{t('admin.reports.lead')}</Text>
      </div>

      <Select
        value={reports.status}
        onChange={(v) => v && reports.setStatus(v)}
        allowDeselect={false}
        disabled={showLoader}
        data={statusData}
        maw={220}
      />

      {showLoader ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : reports.items.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('admin.reports.empty')}</Text>
      ) : (
        <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
          {reports.items.map((g) => {
            const key = keyOf(g);
            const isExpanded = expandedItems[key] !== undefined;
            const isExpandLoading = expandLoading[key] ?? false;

            return (
              <ReportGroupRow
                key={key}
                group={g}
                resolvingStatus={actions.busyKey === key ? actions.busyStatus : null}
                disabled={modBusyKey === key && modSubmitting}
                onResolve={() => void actions.resolve(g, 'resolved')}
                onDismiss={() => void actions.resolve(g, 'dismissed')}
              >
                {/* Akcje moderacyjne inline + przycisk rozwinięcia.
                    Akcje na treści tylko gdy treść istnieje (isModerated !== null) ORAZ grupa ma
                    otwarte zgłoszenia (openCount > 0) — domknięte zgłoszenia chowają akcje;
                    Ukryj/Przywróć wykluczają się wg aktualnego stanu ukrycia. */}
                <Group gap="xs" px={4} pb="xs" pt={2} wrap="wrap">
                  {g.isModerated !== null && g.openCount > 0 && (
                    <>
                      {(g.contentType === 'offer' || g.contentType === 'event') && (
                        <Button
                          component={Link}
                          to={`/admin/moderacja/${g.contentType === 'offer' ? 'oferty' : 'wydarzenia'}/${g.contentId}/edycja`}
                          size="xs"
                          variant="light"
                          color="blue"
                        >
                          {t('admin.reports.actions.edit')}
                        </Button>
                      )}
                      {g.isModerated ? (
                        <Button
                          size="xs"
                          variant="light"
                          color="forest"
                          onClick={() => setPendingMod({ kind: 'restore', group: g })}
                        >
                          {t('admin.reports.actions.restore')}
                        </Button>
                      ) : (
                        <Button
                          size="xs"
                          variant="light"
                          color="orange"
                          onClick={() => setPendingMod({ kind: 'hide', group: g })}
                        >
                          {t('admin.reports.actions.hide')}
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="light"
                        color="tomato"
                        onClick={() => setPendingMod({ kind: 'remove', group: g })}
                      >
                        {t('admin.reports.actions.remove')}
                      </Button>
                    </>
                  )}
                  <Button
                    size="xs"
                    variant="subtle"
                    color="gray"
                    loading={isExpandLoading}
                    onClick={() => void handleToggleExpand(g)}
                  >
                    {isExpanded ? t('admin.reports.collapse') : t('admin.reports.expand')}
                  </Button>
                </Group>

                {/* Rozwinięte zgłoszenia grupy */}
                {isExpanded && expandedItems[key] && (
                  <Stack gap={0} px="md" pb="sm">
                    {expandedItems[key].map((item) => (
                      <Box key={item.id} py="xs" style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}>
                        <Group justify="space-between" wrap="nowrap">
                          <Text fz="xs">
                            {item.reporterName ?? '—'} · {t(`reports.reasons.${item.reason}` as never)}
                          </Text>
                          <Badge
                            size="xs"
                            color={item.status === 'open' ? 'yellow' : item.status === 'resolved' ? 'green' : 'gray'}
                          >
                            {t(`admin.reports.status.${item.status}` as never)}
                          </Badge>
                        </Group>
                        {item.comment && (
                          <Text fz="xs" c="dimmed">{item.comment}</Text>
                        )}
                        <Text fz="xs" c="dimmed">{formatDate(item.createdAt)}</Text>
                      </Box>
                    ))}
                  </Stack>
                )}
              </ReportGroupRow>
            );
          })}
        </Paper>
      )}

      {reports.hasMore && (
        <Center>
          <Button variant="default" loading={reports.loadingMore} onClick={reports.loadMore}>
            {t('admin.reports.loadMore')}
          </Button>
        </Center>
      )}

      {/* Modal potwierdzenia akcji moderacyjnej */}
      <ModerationActionModal
        action={pendingMod?.kind ?? null}
        item={modItem}
        submitting={modSubmitting}
        onConfirm={handleModConfirm}
        onClose={() => { if (!modSubmitting) setPendingMod(null); }}
      />
    </Stack>
  );
};
