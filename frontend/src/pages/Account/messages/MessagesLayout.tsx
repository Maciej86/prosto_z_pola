import { Outlet, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChatLayout } from '../../../components/chat/ChatLayout';
import { ConversationsList } from './ConversationsList';
import { useConversations } from './useConversations';

/**
 * Ramka modułu wiadomości użytkownika — adapter na wspólny `ChatLayout`. Listę pobiera RAZ
 * (`useConversations`) i przekazuje do `ConversationsList`; stan ładowania obsługuje `ChatLayout`
 * (jeden loader na środku). Rozmowa/placeholder w `<Outlet/>`; deep-linki działają (trasy
 * zagnieżdżone: index = lista/placeholder, `:id` = rozmowa, `:id` czyta `useParams`).
 */
export const MessagesLayout = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const { pathname } = useLocation();
  const conv = useConversations();

  // Wybór wątku: zwykła rozmowa ma `:id`; wątek administracji to stały segment `/administracja`
  // (useParams nie da `id`), więc wykrywamy go ze ścieżki — inaczej na telefonie kolumna wątku
  // administracji byłaby ukryta (hasSelection=false pokazuje listę).
  const hasSelection = Boolean(id) || pathname.endsWith('/wiadomosci/administracja');

  return (
    <ChatLayout
      title={t('messages.list.title')}
      lead={t('messages.list.lead')}
      hasSelection={hasSelection}
      loading={conv.loading}
      list={<ConversationsList items={conv.items} markRead={conv.markRead} />}
      detail={<Outlet />}
    />
  );
};
