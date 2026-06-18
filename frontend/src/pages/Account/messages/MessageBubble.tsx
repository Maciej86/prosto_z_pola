import { useTranslation } from 'react-i18next';
import { Text } from '@mantine/core';
import { formatDateTime } from '../../../core/format/datetime';
import { renderMessageBody } from '../../../core/format/mentions';
import type { Message } from '../../../types/models';
import classes from './Messages.module.css';

/** Jeden bąbelek: moje po prawej (forest), rozmówcy po lewej (szary). */
export const MessageBubble = ({ message, mine }: { message: Message; mine: boolean }) => {
  const { t } = useTranslation();
  // senderId === null → nadawca usunął konto: pokazujemy tombstone zamiast treści (RODO).
  const deleted = message.senderId === null;
  return (
    <div className={`${classes.bubble} ${mine ? classes.bubbleMine : classes.bubbleTheirs}`}>
      {deleted ? (
        <Text fs="italic" c="dimmed">
          {t('messages.thread.deletedMessage')}
        </Text>
      ) : (
        <div>{renderMessageBody(message.body, message.mentions, t('messages.mention.unavailable'))}</div>
      )}
      <Text className={classes.bubbleTime}>{formatDateTime(message.createdAt)}</Text>
    </div>
  );
};
