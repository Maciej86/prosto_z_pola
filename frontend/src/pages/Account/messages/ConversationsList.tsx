import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Center, Loader } from '@mantine/core';
import { Mail } from 'lucide-react';
import { useAuth } from '../../../core/auth/auth';
import { useConversations } from './useConversations';
import { ConversationListItem } from './ConversationListItem';
import classes from './Messages.module.css';

/**
 * Lista czatów (panel). Nieprzeczytane na górze — sort robi backend. Renderowana RAZ
 * (w `MessagesLayout`), na desktopie w lewej kolumnie, na telefonie jako trasa index.
 * Podświetla aktywny wątek wg `:id` z URL.
 */
export const ConversationsList = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { id } = useParams();
  const activeId = id ? Number(id) : null;
  const { items, loading, markRead } = useConversations();

  // Po wybraniu wątku zerujemy jego licznik nieprzeczytanych (plakietka znika).
  useEffect(() => {
    if (activeId !== null) markRead(activeId);
  }, [activeId, markRead]);

  return (
    <div className={classes.panel}>
      {loading ? (
        <Center py="xl">
          <Loader color="forest" />
        </Center>
      ) : items.length === 0 ? (
        <div className={classes.empty}>
          <Mail className={classes.emptyMark} size={40} strokeWidth={1.5} aria-hidden />
          <span>{t('messages.list.empty')}</span>
        </div>
      ) : (
        <div className={classes.listScroll}>
          {items.map((conv) => (
            <ConversationListItem
              key={conv.id}
              conv={conv}
              meId={user?.id ?? 0}
              active={conv.id === activeId}
            />
          ))}
        </div>
      )}
    </div>
  );
};
