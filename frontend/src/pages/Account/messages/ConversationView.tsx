import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Button, Text } from '@mantine/core';
import { useAuth } from '../../../core/auth/auth';
import { listMentionableOffers } from '../../../api/messages';
import { useConversation } from './useConversation';
import { useConversationMeta } from './useConversationMeta';
import { useUnreadMessages } from '../UnreadMessagesContext';
import { MessageBubble } from './MessageBubble';
import { ChatThreadFrame } from '../../../components/chat/ChatThreadFrame';
import { ChatComposer } from '../../../components/chat/ChatComposer';
import { useMentionableOffers } from '../../../components/chat/useMentionableOffers';
import classes from '../../../components/chat/Chat.module.css';

/** Widok jednej rozmowy użytkownika — adapter danych na wspólny `ChatThreadFrame`/`ChatComposer`. */
export const ConversationView = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const conversationId = Number(id);
  const { user } = useAuth();
  const conv = useConversation(conversationId);
  const meta = useConversationMeta(conversationId);
  const offers = useMentionableOffers(conversationId, listMentionableOffers);
  const { refresh: refreshUnread } = useUnreadMessages();

  // Po wczytaniu historii backend oznaczył wątek przeczytanym — odświeżamy łączny licznik
  // w nawigacji, żeby zdjąć z plakietki nieprzeczytane z tego wątku.
  useEffect(() => {
    if (!conv.loading) refreshUnread();
  }, [conversationId, conv.loading, refreshUnread]);

  // Tytuł nagłówka: „Czat z rolnikiem/klientem {name}"; gdy druga strona usunęła konto —
  // „Czat z usuniętym użytkownikiem"; bez meta — ogólny.
  const otherName = meta ? (meta.otherFarmName ?? meta.otherDisplayName) : null;
  const headerTitle = !meta
    ? t('messages.list.title')
    : !otherName
      ? t('messages.list.withDeleted')
      : meta.otherRole === 'farmer'
        ? t('messages.list.withFarmer', { name: otherName })
        : t('messages.list.withCustomer', { name: otherName });

  const newestId = conv.messages.length ? conv.messages[conv.messages.length - 1].id : null;

  return (
    <ChatThreadFrame
      title={headerTitle}
      backLabel={t('messages.thread.back')}
      backTo="/konto/wiadomosci"
      scrollKey={newestId}
      loading={conv.loading}
      isEmpty={conv.messages.length === 0}
      emptySlot={
        <div className={classes.threadEmpty}>
          <span className={classes.emptyMark}>🌾</span>
          <Text c="dimmed">{t('messages.thread.empty')}</Text>
        </div>
      }
      composer={
        <ChatComposer
          offers={offers}
          sending={conv.sending}
          onSend={conv.send}
          placeholder={t('messages.thread.placeholder')}
          sendLabel={t('messages.thread.send')}
          nudge={t('messages.thread.nudge')}
        />
      }
    >
      {conv.hasOlder && (
        <div className={classes.loadOlderRow}>
          <Button
            variant="subtle"
            color="forest"
            size="xs"
            loading={conv.loadingOlder}
            onClick={() => void conv.loadOlder()}
          >
            {t('messages.thread.loadOlder')}
          </Button>
        </div>
      )}
      {conv.messages.map((m) => (
        <MessageBubble key={m.id} message={m} mine={!!user && m.senderId === user.id} />
      ))}
    </ChatThreadFrame>
  );
};
