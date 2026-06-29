import { useTranslation } from 'react-i18next';
import { Badge, Box, Button, Group, Stack, Text } from '@mantine/core';
import type { ReportGroup } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

const REASON_KEYS = ['spam', 'fraud', 'offensive', 'misleading', 'other'] as const;

interface Props {
  group: ReportGroup;
  /** Który status jest aktualnie domykany w tej grupie (loader na tym przycisku, blokada drugiego). */
  resolvingStatus: 'resolved' | 'dismissed' | null;
  /** Inna akcja w toku (np. moderacja) — blokuje oba przyciski bez loadera. */
  disabled: boolean;
  onResolve: () => void;
  onDismiss: () => void;
  children?: React.ReactNode; // miejsce na akcje moderacyjne + rozwinięcie (wstrzykiwane przez stronę)
}

/** Wiersz grupy zgłoszeń: treść + licznik + rozkład powodów + domknięcie. */
export const ReportGroupRow = ({ group, resolvingStatus, disabled, onResolve, onDismiss, children }: Props) => {
  const { t } = useTranslation();
  const reasons = REASON_KEYS.filter((r) => group.reasons[r] > 0)
    .map((r) => `${group.reasons[r]}× ${t(`reports.reasons.${r}` as never)}`).join(', ');

  return (
    <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={2} style={{ minWidth: 0 }}>
          <Group gap="xs">
            <Badge variant="light" color="gray">{t(`admin.reports.type.${group.contentType}` as never)}</Badge>
            <Text fw={600} c="forest.9" truncate>{group.title ?? t('admin.reports.contentUnavailable')}</Text>
          </Group>
          <Text fz="xs" c="dimmed">{group.ownerName ?? '—'} · {t('admin.reports.reportedCount', { count: group.count })} · {reasons}</Text>
          <Text fz="xs" c="dimmed">{formatDate(group.latestAt)}</Text>
        </Stack>
        {/* Domknięcie tylko gdy zostały otwarte zgłoszenia; już rozpatrzone/odrzucone → brak przycisków. */}
        {group.openCount > 0 && (
          <Group gap="xs" wrap="nowrap">
            <Button
              size="xs"
              variant="light"
              color="forest"
              loading={resolvingStatus === 'resolved'}
              disabled={disabled || resolvingStatus === 'dismissed'}
              onClick={onResolve}
            >
              {t('admin.reports.actions.resolve')}
            </Button>
            <Button
              size="xs"
              variant="default"
              loading={resolvingStatus === 'dismissed'}
              disabled={disabled || resolvingStatus === 'resolved'}
              onClick={onDismiss}
            >
              {t('admin.reports.actions.dismiss')}
            </Button>
          </Group>
        )}
      </Group>
      {children}
    </Box>
  );
};
