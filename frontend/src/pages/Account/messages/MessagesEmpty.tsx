import { useTranslation } from 'react-i18next';
import { ChatEmptyDetail } from '../../../components/chat/ChatEmptyDetail';

/**
 * Placeholder w prawej kolumnie na desktopie, gdy nie wybrano rozmowy — adapter na wspólny
 * `ChatEmptyDetail`. Na telefonie trasa index pokazuje listę, więc widoczny realnie tylko md+.
 */
export const MessagesEmpty = () => {
  const { t } = useTranslation();
  return <ChatEmptyDetail text={t('messages.list.pickHint')} />;
};
