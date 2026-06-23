import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from '@mantine/core';
import { formatDateTime } from '../../../core/format/datetime';
import { renderMessageBody } from '../../../core/format/mentions';
import { ChatThreadFrame } from '../../../components/chat/ChatThreadFrame';
import { ChatBubble } from '../../../components/chat/ChatBubble';
import { ChatComposer } from '../../../components/chat/ChatComposer';
import classes from '../../../components/chat/Chat.module.css';
import { useUnreadMessages } from '../UnreadMessagesContext';
import { useAdminThread } from './useAdminThread';

/**
 * Wątek „Administracja" w skrzynce użytkownika — adapter na wspólne `ChatThreadFrame`/`ChatBubble`/
 * `ChatComposer` (ten sam wygląd co rozmowy peer). Wiadomości administracji po lewej (zawsze podpis
 * „Administracja", bez nicku konkretnego admina), własne po prawej. Użytkownik nie wstawia wzmianek
 * (administracja nie ma ofert), więc lista podpowiedzi jest pusta; linki ofert od admina renderują się.
 */
export const AdminThreadView = () => {
  const { t } = useTranslation();
  const { messages, loading, send, sending } = useAdminThread();
  const { refresh: refreshUnread } = useUnreadMessages();

  // Po wczytaniu historii backend oznaczył wątek przeczytanym — odświeżamy łączny licznik
  // nieprzeczytanych w nawigacji (jak w ConversationView dla rozmów peer).
  useEffect(() => {
    if (!loading) refreshUnread();
  }, [loading, refreshUnread]);

  const newestId = messages.length ? messages[messages.length - 1].id : null;

  return (
    <ChatThreadFrame
      title={t('messages.admin.label')}
      backLabel={t('messages.thread.back')}
      backTo="/konto/wiadomosci"
      scrollKey={newestId}
      loading={loading}
      isEmpty={messages.length === 0}
      emptySlot={
        <div className={classes.threadEmpty}>
          <span className={classes.emptyMark}>📣</span>
          <Text c="dimmed">{t('messages.admin.lead')}</Text>
        </div>
      }
      composer={
        <ChatComposer
          sending={sending}
          onSend={send}
          placeholder={t('messages.admin.composer.placeholder')}
          sendLabel={t('messages.admin.composer.send')}
        />
      }
    >
      {messages.map((m) => (
        <ChatBubble
          key={m.id}
          mine={!m.fromAdmin}
          time={formatDateTime(m.createdAt)}
          authorLabel={m.fromAdmin ? t('messages.admin.label') : undefined}
        >
          {renderMessageBody(m.body, m.mentions, t('messages.mention.unavailable'), m.fromAdmin)}
        </ChatBubble>
      ))}
    </ChatThreadFrame>
  );
};
