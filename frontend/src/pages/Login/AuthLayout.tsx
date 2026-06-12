import type { ReactNode } from 'react';
import { Flower2 } from 'lucide-react';
import classes from './Auth.module.css';

/**
 * Wspólna rama ekranów auth (logowanie + rejestracja) — układ split-screen
 * z makiety theme/logowanie.html. Lewa strona to stały panel edytorialny,
 * prawa to slot (`children`) na konkretny formularz.
 */
export const AuthLayout = ({ children }: { children: ReactNode }) => (
  <main className={classes.auth}>
    {/* LEWA: panel wizualny */}
    <aside className={classes.visual}>
      <a href="/" className={classes.brand}>
        <span className={classes.brandMark}>
          <Flower2 size={26} />
        </span>
        <span>
          Prosto z  Pola
          <small>skup po stronie rolnika</small>
        </span>
      </a>

      <div>
        <p className={classes.eyebrow}>Świeże zbiory</p>
        <h1 className={classes.headline}>
          Kupuj <em>prosto</em>
          <br className={classes.brk} />
          z pola.
          <br className={classes.brk} />
          Sprzedawaj <em>bez</em>
          <br className={classes.brk} />
          pośredników.
        </h1>
        <p className={classes.sub}>
          Rolnicy wystawiają to, co dziś dojrzało. Klienci kupują polskie warzywa
          i owoce w cenie z  pola — nie z półki.
        </p>
      </div>

      <div className={classes.stats}>
        <div className={classes.stat}>
          <strong>1  240</strong>
          <span>czynnych ofert</span>
        </div>
        <div className={classes.stat}>
          <strong>38%</strong>
          <span>taniej niż w  sklepie</span>
        </div>
        <div className={classes.stat}>
          <strong>0</strong>
          <span>pośredników</span>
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
