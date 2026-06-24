import { OfferForm } from '../../Account/offer/OfferForm';
import { adminUpdateOffer, getAdminOffer } from '../../../api/moderation';

/** Edycja oferty przez administrację — ten sam formularz co rolnik, inny odczyt + zapis + powrót. */
export const AdminOfferEditPage = () => (
  <OfferForm
    options={{
      // Wczytanie i zapis przez trasy admina (bez guardu właściciela) — admin moderuje cudze oferty.
      onLoadOverride: getAdminOffer,
      onSubmitOverride: (id, input) =>
        adminUpdateOffer(id, input).then((r) => r.data ?? { id }),
      redirectTo: '/admin/moderacja',
    }}
  />
);
