import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Box, Button, Center, Loader, Text } from '@mantine/core';
import { useAuth } from '../../../core/auth/auth';
import { useConversation } from './useConversation';
import { useConversationMeta } from './useConversationMeta';
import { useUnreadMessages } from '../UnreadMessagesContext';
import { MessageBubble } from './MessageBubble';
import { MessageComposer } from './MessageComposer';
import classes from './Messages.module.css';

/** Widok jednej rozmowy: nagłówek z „wstecz", historia (bąbelki) + pole pisania. */
export const ConversationView = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const conversationId = Number(id);
  const { user } = useAuth();
  const conv = useConversation(conversationId);
  const meta = useConversationMeta(conversationId);
  const { refresh: refreshUnread } = useUnreadMessages();

  // Po wczytaniu historii backend oznaczył wątek przeczytanym — odświeżamy łączny licznik
  // w nawigacji, żeby zdjąć z plakietki nieprzeczytane z tego wątku.
  useEffect(() => {
    if (!conv.loading) refreshUnread();
  }, [conversationId, conv.loading, refreshUnread]);

  // Tytuł nagłówka: „Czat z rolnikiem/klientem {name}" gdy znamy rozmówcę; gdy druga strona
  // usunęła konto (brak nazwy) — „Czat z usuniętym użytkownikiem"; bez meta — ogólny.
  const otherName = meta ? (meta.otherFarmName ?? meta.otherDisplayName) : null;
  const headerTitle = !meta
    ? t('messages.list.title')
    : !otherName
      ? t('messages.list.withDeleted')
      : meta.otherRole === 'farmer'
        ? t('messages.list.withFarmer', { name: otherName })
        : t('messages.list.withCustomer', { name: otherName });
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastMessageId = useRef<number | null>(null);

  // Auto-scroll na dół TYLKO gdy pojawi się nowa NAJNOWSZA wiadomość (append) lub przy
  // pierwszym załadowaniu. Przy doładowaniu starszych (prepend) najnowsze id się nie zmienia,
  // więc widok nie przeskakuje na dół.
  const newestId = conv.messages.length ? conv.messages[conv.messages.length - 1].id : null;
  useEffect(() => {
    if (newestId !== null && newestId !== lastMessageId.current) {
      lastMessageId.current = newestId;
      bottomRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [newestId]);

  // Reset śledzonego id przy zmianie rozmowy, by pierwsze załadowanie znów scrollowało na dół.
  useEffect(() => {
    lastMessageId.current = null;
  }, [conversationId]);

  return (
    <div className={`${classes.panel} ${classes.thread}`}>
      <div className={classes.threadHead}>
        {/* „Wstecz" tylko na telefonie — na desktopie lista jest zawsze obok. */}
        <Box hiddenFrom="md">
          <Link to="/konto/wiadomosci" className={classes.backBtn}>
            <span aria-hidden>←</span>
            {t('messages.thread.back')}
          </Link>
        </Box>
        <h2 className={classes.threadTitle}>{headerTitle}</h2>
      </div>

      <div className={classes.messages}>
        {conv.loading ? (
          <Center py="xl">
            <Loader color="forest" />
          </Center>
        ) : conv.messages.length === 0 ? (
          <div className={classes.threadEmpty}>
            <span className={classes.emptyMark}>🌾</span>
            <Text c="dimmed">{t('messages.thread.empty')}</Text>
          </div>
        ) : (
          <>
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
            <div ref={bottomRef} />
          </>
        )}
      </div>

      <div className={classes.composer}>
        <MessageComposer conversationId={conversationId} sending={conv.sending} onSend={conv.send} />
      </div>
    </div>
  );
};
