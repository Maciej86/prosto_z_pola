import { useTranslation } from 'react-i18next';
import { Logo } from '../Logo';
import classes from './Footer.module.css';

/** Stopka stron publicznych (katalog, oferta) — marka + nota, jak w makiecie. */
export const Footer = () => {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  return (
    <footer className={classes.foot}>
      <Logo size={30} />
      <p>{t('footer.copyright', { year })}</p>
    </footer>
  );
};
