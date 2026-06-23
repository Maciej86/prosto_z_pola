import { useTranslation } from 'react-i18next';
import { Text } from '@mantine/core';
import { formatDateTime } from '../../../core/format/datetime';
import { renderMessageBody } from '../../../core/format/mentions';
import { ChatThreadFrame } from '../../../components/chat/ChatThreadFrame';
import { ChatBubble } from '../../../components/chat/ChatBubble';
import { ChatComposer } from '../../../components/chat/ChatComposer';
import classes from '../../../components/chat/Chat.module.css';
import { listAdminMentionableOffers } from '../../../api/adminMessages';
import { useMentionableOffers } from '../../../components/chat/useMentionableOffers';
import { useAdminThread } from './useAdminThread';

/**
 * Widok wątku administracja↔użytkownik w panelu admina — adapter na wspólne `ChatThreadFrame`/
 * `ChatBubble`/`ChatComposer`. Bańki administracji (`fromAdmin`) po prawej, z podpisem autora
 * (display_name admina). `@oferty` działa, gdy odbiorcą jest rolnik (oferty z `useMentionableOffers`).
 */
export const AdminThreadView = ({
  userId,
  userName,
  onBack,
  onSent,
}: {
  userId: number;
  userName: string | null;
  onBack: () => void;
  onSent?: () => void;
}) => {
  const { t } = useTranslation();
  const { messages, loading, send, sending } = useAdminThread(userId);
  const offers = useMentionableOffers(userId, listAdminMentionableOffers);

  const title = userName ? t('admin.messages.withUser', { name: userName }) : t('admin.messages.thread');
  const newestId = messages.length ? messages[messages.length - 1].id : null;

  // Po udanej wysyłce odświeżamy listę wątków (nowy wątek / aktualny podgląd ostatniej wiadomości).
  const handleSend = async (body: string): Promise<boolean> => {
    const ok = await send(body);
    if (ok) onSent?.();
    return ok;
  };

  return (
    <ChatThreadFrame
      title={title}
      backLabel={t('admin.messages.back')}
      onBack={onBack}
      scrollKey={newestId}
      loading={loading}
      isEmpty={messages.length === 0}
      emptySlot={
        <div className={classes.threadEmpty}>
          <span className={classes.emptyMark}>✉️</span>
          <Text c="dimmed">{t('admin.messages.threadEmpty')}</Text>
        </div>
      }
      composer={
        <ChatComposer
          offers={offers}
          sending={sending}
          onSend={handleSend}
          placeholder={t('admin.messages.composer.placeholder')}
          sendLabel={t('admin.messages.composer.send')}
        />
      }
    >
      {messages.map((m) => (
        <ChatBubble
          key={m.id}
          mine={m.fromAdmin}
          time={formatDateTime(m.createdAt)}
          authorLabel={
            m.fromAdmin
              ? m.senderAdminName
                ? t('admin.messages.youAs', { name: m.senderAdminName })
                : t('admin.messages.from.admin')
              : undefined
          }
        >
          {renderMessageBody(m.body, m.mentions, t('messages.mention.unavailable'), m.fromAdmin)}
        </ChatBubble>
      ))}
    </ChatThreadFrame>
  );
};
