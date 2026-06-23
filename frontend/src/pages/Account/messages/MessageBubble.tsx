import { useTranslation } from 'react-i18next';
import { Text } from '@mantine/core';
import { formatDateTime } from '../../../core/format/datetime';
import { renderMessageBody } from '../../../core/format/mentions';
import { ChatBubble } from '../../../components/chat/ChatBubble';
import type { Message } from '../../../types/models';

/** Bąbelek rozmowy użytkownika — adapter na wspólny `ChatBubble` (z obsługą wzmianek i tombstone). */
export const MessageBubble = ({ message, mine }: { message: Message; mine: boolean }) => {
  const { t } = useTranslation();
  // senderId === null → nadawca usunął konto: pokazujemy tombstone zamiast treści (RODO).
  const deleted = message.senderId === null;
  return (
    <ChatBubble mine={mine} time={formatDateTime(message.createdAt)}>
      {deleted ? (
        <Text fs="italic" c="dimmed">
          {t('messages.thread.deletedMessage')}
        </Text>
      ) : (
        renderMessageBody(message.body, message.mentions, t('messages.mention.unavailable'))
      )}
    </ChatBubble>
  );
};
