import classes from './OfferDetail.module.css';

/**
 * Tytuł oferty w rozmiarze hero strony głównej. Drugie słowo akcentujemy na tomato
 * (kursywa), jak `<em>` w „Co dziś <em>dojrzało</em> blisko Ciebie?".
 */
export const OfferTitle = ({ title }: { title: string }) => {
  const [first, second, ...rest] = title.split(' ');
  return (
    <h1 className={classes.offerTitle}>
      {first}
      {second && (
        <>
          {' '}
          <em>{second}</em>
        </>
      )}
      {rest.length > 0 && ` ${rest.join(' ')}`}
    </h1>
  );
};
