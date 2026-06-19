import type { ReactNode } from 'react';
import { Badge, Flex, Group, Image, Text } from '@mantine/core';
import { CalendarCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '../../../core/format/datetime';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { eventStatus, type EventStatus } from './eventStatus';
import classes from './EventSummary.module.css';

// Wyróżnienie statusu wydarzenia kolorem badge'a — analogicznie do statusów ofert.
const STATUS_COLOR: Record<EventStatus, string> = {
  ongoing: 'forest',
  upcoming: 'blue',
  ended: 'gray',
};

/**
 * Wspólny „korpus" karty wydarzenia (panel): okładka + tytuł + opis (sanityzowany HTML) +
 * opcjonalny `subtitle`, oraz badge daty (+ opcjonalny badge „ukryte").
 *
 * Responsywnie: na desktopie data jest po prawej (układ dwukolumnowy), na mobile przenosi się
 * NAD informacje (układ jednokolumnowy) — `row-reverse` od breakpointu `sm` ustawia datę
 * (pierwszy element w DOM) po prawej, a `column` poniżej `sm` daje ją u góry.
 */
export const EventSummary = ({
  title,
  description,
  coverUrl,
  startsAt,
  endsAt,
  hidden,
  subtitle,
}: {
  title: string;
  description: string | null;
  coverUrl: string | null;
  startsAt: string;
  endsAt: string | null;
  hidden?: boolean;
  subtitle?: ReactNode;
}) => {
  const { t } = useTranslation();
  const status = eventStatus(startsAt, endsAt);

  return (
    <Flex
      direction={{ base: 'column', sm: 'row-reverse' }}
      justify={{ base: 'flex-start', sm: 'space-between' }}
      align={{ base: 'stretch', sm: 'flex-start' }}
      gap="sm"
    >
      <Flex
        direction="column"
        gap={4}
        align={{ base: 'flex-start', sm: 'flex-end' }}
        style={{ flexShrink: 0 }}
      >
        <Badge color={STATUS_COLOR[status]} variant={status === 'ongoing' ? 'filled' : 'light'}>
          {t(`account.events.status.${status}`)}
        </Badge>
        <Badge color="forest" variant="light" leftSection={<CalendarCheck size={12} />}>
          {formatDateTime(startsAt)}
        </Badge>
        {hidden && (
          <Badge color="gray" variant="outline" size="sm" tt="none" fw={500}>
            {t('account.events.list.hiddenBadge')}
          </Badge>
        )}
      </Flex>

      <Group gap="sm" wrap="nowrap" align="flex-start" style={{ flex: 1, minWidth: 0 }}>
        {coverUrl && (
          <Image
            src={assetUrl(thumbUrlOf(coverUrl))}
            w={64}
            h={64}
            radius="md"
            fit="cover"
            style={{ flexShrink: 0 }}
          />
        )}
        <div style={{ minWidth: 0 }}>
          <Text fw={600} c="forest.9" truncate>
            {title}
          </Text>
          {description && (
            // Opis sanityzowany na zapisie (backend: sanitizeOrNull, biała lista tagów jak
            // w ofertach), więc renderowanie HTML jest bezpieczne.
            <div className={classes.desc} dangerouslySetInnerHTML={{ __html: description }} />
          )}
          {subtitle}
        </div>
      </Group>
    </Flex>
  );
};
