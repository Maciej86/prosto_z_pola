import { LocationSection } from '../../../components/LocationSection/LocationSection';
import type { PublicEventDetail } from '../../../types/models';

/** „Gdzie" — uniwersalny boks lokalizacji z danymi organizatora wydarzenia. */
export const EventLocation = ({ event }: { event: PublicEventDetail }) => (
  <LocationSection lat={event.lat} lng={event.lng} address={event.address} directions={event.directions} />
);
