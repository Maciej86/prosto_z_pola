import { useTranslation } from 'react-i18next';
import { Mail } from 'lucide-react';
import classes from './Messages.module.css';

/**
 * Placeholder w prawej kolumnie na desktopie, gdy nie wybrano rozmowy. Na telefonie trasa
 * index pokazuje listę, więc ten widok jest realnie widoczny tylko obok listy (md+).
 */
export const MessagesEmpty = () => {
  const { t } = useTranslation();
  return (
    <div className={`${classes.panel} ${classes.thread}`}>
      <div className={classes.threadEmpty}>
        <Mail className={classes.emptyMark} size={40} strokeWidth={1.5} aria-hidden />
        <span>{t('messages.list.pickHint')}</span>
      </div>
    </div>
  );
};
