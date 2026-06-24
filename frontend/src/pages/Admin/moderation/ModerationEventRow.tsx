import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ActionIcon, Badge, Group, Menu, Stack, Text } from '@mantine/core';
import { Eye, EyeOff, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import type { ModerationEvent } from '../../../types/models';

export interface ModerationEventRowProps {
  event: ModerationEvent;
  busy: boolean;
  isLast: boolean;
  onHide: () => void;
  onRestore: () => void;
  onRemove: () => void;
}

/** Wiersz listy wydarzeń moderacji. Menu akcji: Edytuj (nawigacja), Ukryj/Przywróć, Usuń. */
export const ModerationEventRow = ({ event, busy, isLast, onHide, onRestore, onRemove }: ModerationEventRowProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Group
      justify="space-between"
      wrap="nowrap"
      p="sm"
      style={{ borderBottom: isLast ? undefined : '1px solid var(--mantine-color-gray-3)' }}
    >
      <Stack gap={2} style={{ minWidth: 0 }}>
        <Group gap="xs" wrap="nowrap">
          <Text fw={600} truncate>{event.title}</Text>
          {event.hidden && !event.isModerated && (
            <Badge variant="light" color="gray" style={{ flexShrink: 0 }}>
              {t('admin.moderation.eventsList.hiddenBadge')}
            </Badge>
          )}
          {event.isModerated && (
            <Badge variant="light" color="tomato" style={{ flexShrink: 0 }}>
              {t('admin.moderation.moderated')}
            </Badge>
          )}
        </Group>
        <Text size="sm" c="dimmed" truncate>
          {event.organizerName ?? '—'} · {event.eventDate}
        </Text>
      </Stack>

      <Menu position="bottom-end" shadow="md" radius="md" withinPortal>
        <Menu.Target>
          <ActionIcon
            variant="subtle"
            color="gray"
            disabled={busy}
            aria-label={t('admin.moderation.actions.menuLabel')}
            style={{ flexShrink: 0 }}
          >
            <MoreVertical size={18} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item
            leftSection={<Pencil size={16} />}
            onClick={() => navigate(`/admin/moderacja/wydarzenia/${event.id}/edycja`)}
          >
            {t('admin.moderation.actions.edit')}
          </Menu.Item>
          {event.isModerated ? (
            <Menu.Item leftSection={<Eye size={16} />} onClick={onRestore}>
              {t('admin.moderation.actions.restore')}
            </Menu.Item>
          ) : (
            <Menu.Item leftSection={<EyeOff size={16} />} onClick={onHide}>
              {t('admin.moderation.actions.hide')}
            </Menu.Item>
          )}
          <Menu.Item color="tomato" leftSection={<Trash2 size={16} />} onClick={onRemove}>
            {t('admin.moderation.actions.remove')}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </Group>
  );
};
