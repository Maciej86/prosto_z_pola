import { Trans, useTranslation } from 'react-i18next';
import { Button, Group, TextInput } from '@mantine/core';
import { useYieldCalculator } from '../hooks/useYieldCalculator';
import { useReveal } from '../hooks/useReveal';
import { SectionHead } from './SectionHead';
import type { YieldProduct } from '../logic/yield';
import s from '../landing.module.css';

const PRODUCTS: YieldProduct[] = ['jablka', 'ziemniaki'];
const zl = (v: number) => v.toLocaleString('pl-PL');

/** „Skup czy sąsiad?” — rachunek na liczbach sprzedającego; wyniki w boksach jak cena oferty. */
export const YieldCalculator = () => {
  const { t } = useTranslation();
  const calc = useYieldCalculator();
  const ref = useReveal<HTMLElement>();
  const max = Math.max(calc.result.buyTotal, calc.result.ownTotal, 1);

  return (
    <section ref={ref} className={s.section}>
      <div className={s.calc}>
        <div className={s.card} data-reveal>
          <SectionHead
            eyebrow={t('landing.sellers.calculator.eyebrow')}
            title={<Trans i18nKey="landing.sellers.calculator.titleHtml" components={{ em: <em /> }} />}
          >
            <p className={s.lead}>{t('landing.sellers.calculator.text')}</p>
          </SectionHead>
          <Group gap="xs" mb="md" role="group" aria-label={t('landing.sellers.calculator.product')}>
            {PRODUCTS.map((p) => (
              <Button
                key={p}
                radius="xl"
                size="sm"
                color="forest.9"
                variant={calc.product === p ? 'filled' : 'default'}
                aria-pressed={calc.product === p}
                onClick={() => calc.setProduct(p)}
              >
                {t(`landing.sellers.calculator.products.${p}`)}
              </Button>
            ))}
          </Group>
          <TextInput
            label={t('landing.sellers.calculator.kg')}
            inputMode="decimal"
            radius="md"
            size="md"
            mb="sm"
            value={calc.kgText}
            onChange={(e) => calc.setKgText(e.currentTarget.value)}
          />
          <TextInput
            label={t('landing.sellers.calculator.price')}
            inputMode="decimal"
            radius="md"
            size="md"
            value={calc.priceText}
            onChange={(e) => calc.setPriceText(e.currentTarget.value)}
          />
        </div>

        <div className={s.calcResults} aria-live="polite" data-reveal>
          {calc.valid ? (
            <>
              <div className={s.priceBoxMuted}>
                <div className={s.priceLabel}>{t('landing.sellers.calculator.buyLabel')}</div>
                <div className={s.priceValue}>{zl(calc.result.buyTotal)} zł</div>
                <div className={s.bar}>
                  <div className={s.barFill} style={{ width: `${(calc.result.buyTotal / max) * 100}%` }} />
                </div>
              </div>
              <div className={s.priceBox}>
                <div className={s.priceLabel}>{t('landing.sellers.calculator.ownLabel')}</div>
                <div className={s.priceValue}>{zl(calc.result.ownTotal)} zł</div>
                <div className={s.bar} style={{ background: 'rgba(251,248,240,0.16)' }}>
                  <div className={s.barFill} style={{ width: `${(calc.result.ownTotal / max) * 100}%` }} />
                </div>
              </div>
              <strong>{t('landing.sellers.calculator.diff', { diff: zl(calc.result.difference) })}</strong>
            </>
          ) : (
            <p className={s.lead}>{t('landing.sellers.calculator.invalid')}</p>
          )}
          <p className={s.muted} style={{ margin: 0 }}>
            {t('landing.sellers.calculator.buyNote', { price: zl(calc.buyPricePerKg) })} ·{' '}
            <a href={calc.buySource} target="_blank" rel="noopener noreferrer">
              {t('landing.sellers.calculator.source')}
            </a>
            <br />
            {t('landing.sellers.calculator.disclaimer')}
          </p>
        </div>
      </div>
    </section>
  );
};
