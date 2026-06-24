import { EventForm } from '../../Account/events/EventForm';
import { adminUpdateEvent, getAdminEvent } from '../../../api/moderation';

/** Edycja wydarzenia przez administrację — ten sam formularz co rolnik, inny odczyt + zapis + powrót. */
export const AdminEventEditPage = () => (
  <EventForm
    options={{
      // Wczytanie i zapis przez trasy admina (bez guardu właściciela) — admin moderuje cudze wydarzenia.
      onLoadOverride: getAdminEvent,
      onSubmitOverride: (id, input) =>
        adminUpdateEvent(id, input).then((r) => r.data ?? { id }),
      redirectTo: '/admin/moderacja',
    }}
  />
);
