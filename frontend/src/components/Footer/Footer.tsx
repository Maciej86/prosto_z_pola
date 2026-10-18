import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Logo } from '../Logo';
import classes from './Footer.module.css';

const FOOTER_LINKS = [
  { to: '/o-nas', label: 'footer.links.how' },
  { to: '/kupuj', label: 'footer.links.buyers' },
  { to: '/sprzedawaj', label: 'footer.links.sellers' },
  { to: '/kontakt', label: 'footer.links.contact' },
  { to: '/regulamin', label: 'footer.links.terms' },
  { to: '/prywatnosc', label: 'footer.links.privacy' },
] as const;

/** Stopka stron publicznych (katalog, oferta, landingi) — marka, linki, nota. */
export const Footer = () => {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  return (
    <footer className={classes.foot}>
      <Logo size={30} />
      <nav className={classes.links} aria-label={t('nav.about')}>
        {FOOTER_LINKS.map((l) => (
          <Link key={l.to} to={l.to}>
            {t(l.label)}
          </Link>
        ))}
      </nav>
      <p>{t('footer.copyright', { year })}</p>
    </footer>
  );
};
