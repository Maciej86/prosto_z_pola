import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useLocation } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { useAuth } from '../../../core/auth/auth';
import { ConversationListItem } from './ConversationListItem';
import type { ConversationSummary } from '../../../types/models';
import classes from '../../../components/chat/Chat.module.css';

/**
 * Lista czatów (panel). Dane (`items`, `markRead`) dostarcza `MessagesLayout` — dzięki temu
 * stan ładowania może obsłużyć `ChatLayout` (jeden loader na środku). Podświetla aktywny wątek
 * wg `:id` z URL (peer) lub ścieżki `/administracja`.
 */
export const ConversationsList = ({
  items,
  markRead,
}: {
  items: ConversationSummary[];
  markRead: (id: number) => void;
}) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { id } = useParams();
  const { pathname } = useLocation();
  const activeId = id ? Number(id) : null;
  const adminActive = pathname.endsWith('/wiadomosci/administracja');

  // Po wybraniu wątku peer zerujemy jego licznik nieprzeczytanych (plakietka znika).
  useEffect(() => {
    if (activeId !== null) markRead(activeId);
  }, [activeId, markRead]);

  // Po wejściu w wątek administracji zerujemy jego badge lokalnie.
  useEffect(() => {
    if (adminActive) {
      const adminConv = items.find((c) => c.kind === 'admin');
      if (adminConv) markRead(adminConv.id);
    }
  }, [adminActive, items, markRead]);

  return (
    <div className={classes.panel}>
      {items.length === 0 ? (
        <div className={classes.empty}>
          <Mail className={classes.emptyMark} size={40} strokeWidth={1.5} aria-hidden />
          <span>{t('messages.list.empty')}</span>
        </div>
      ) : (
        <div className={classes.listScroll}>
          {items.map((conv) => (
            <ConversationListItem
              key={`${conv.kind}-${conv.id}`}
              conv={conv}
              meId={user?.id ?? 0}
              active={conv.kind === 'admin' ? adminActive : conv.id === activeId}
            />
          ))}
        </div>
      )}
    </div>
  );
};
