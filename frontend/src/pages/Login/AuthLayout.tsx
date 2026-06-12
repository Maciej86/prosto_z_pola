import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Flower2 } from 'lucide-react';
import classes from './Auth.module.css';

/**
 * Wspólna rama ekranów auth (logowanie + rejestracja) — układ split-screen
 * z makiety theme/logowanie.html. Lewa strona to stały panel edytorialny,
 * prawa to slot (`children`) na konkretny formularz.
 */
export const AuthLayout = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation('auth');

  return (
    <main className={classes.auth}>
      {/* LEWA: panel wizualny */}
      <aside className={classes.visual}>
        <a href="/" className={classes.brand}>
          <span className={classes.brandMark}>
            <Flower2 size={26} />
          </span>
          <span>
            {t('brand.name')}
            <small>{t('brand.tagline')}</small>
          </span>
        </a>

        <div>
          <p className={classes.eyebrow}>{t('visual.eyebrow')}</p>
          <h1 className={classes.headline}>
            <Trans
              ns="auth"
              i18nKey="visual.headline"
              components={{ em: <em />, br: <br className={classes.brk} /> }}
            />
          </h1>
          <p className={classes.sub}>{t('visual.sub')}</p>
        </div>

        <div className={classes.stats}>
          <div className={classes.stat}>
            <strong>{t('visual.stats.offers.value')}</strong>
            <span>{t('visual.stats.offers.label')}</span>
          </div>
          <div className={classes.stat}>
            <strong>{t('visual.stats.cheaper.value')}</strong>
            <span>{t('visual.stats.cheaper.label')}</span>
          </div>
          <div className={classes.stat}>
            <strong>{t('visual.stats.middlemen.value')}</strong>
            <span>{t('visual.stats.middlemen.label')}</span>
          </div>
        </div>

        {/* dekoracyjne plamy */}
        <span className={`${classes.blob} ${classes.blob1}`} />
        <span className={`${classes.blob} ${classes.blob2}`} />
      </aside>

      {/* PRAWA: formularz */}
      <section className={classes.formWrap}>
        <div className={classes.form}>{children}</div>
      </section>
    </main>
  );
};
