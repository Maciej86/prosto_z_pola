import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Button, Group, Stack, Text } from '@mantine/core';
import { Check, EyeOff, Mail, MapPin, QrCode, ShoppingBasket, Sprout, Star, User, X } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { Reservation } from '../../../types/models';
import type { ReservationAction } from './useReservations';
import { RESERVATION_STATUS_META } from './reservationStatus';
import { isCounterpartyBlocked } from './counterpartyBlocked';
import { offerHiddenNotice } from './offerHiddenNotice';
import { MessageModal } from '../../Offers/MessageModal';
import { useStartMessage } from '../../Offers/useStartMessage';
import { ReservationMapModal } from './ReservationMapModal';
import { formatDate } from '../../../core/format/datetime';
import { formatQuantity, unitNoun } from '../../../core/format/units';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import classes from './ReservationCard.module.css';

/** Mapowanie nazwy koloru statusu na zmienną CSS motywu (akcent bocznego kuponu). */
const ACCENT_VAR: Record<string, string> = {
  forest: 'var(--mantine-color-forest-6)',
  tomato: 'var(--mantine-color-tomato-6)',
  honey: 'var(--mantine-color-honey-6)',
  gray: 'var(--mantine-color-gray-6)',
};

export interface ReservationCardProps {
  reservation: Reservation;
  /** Z czyjej perspektywy patrzymy: rolnik widzi klienta i akcje; klient — gospodarstwo i QR. */
  perspective: 'farmer' | 'customer';
  /** Akcja w toku na TEJ rezerwacji (null = bezczynna) — spinner tylko na jej przycisku. */
  busyAction?: ReservationAction | null;
  onShowQr?: (r: Reservation) => void;
  onConfirm?: (id: number) => void;
  onReject?: (id: number) => void;
  onCancel?: (id: number) => void;
  onPickup?: (id: number) => void;
  /** Klient: wystaw/edytuj opinię o rolniku (tylko po potwierdzeniu rezerwacji). */
  onReview?: (r: Reservation) => void;
}

/**
 * Boks rezerwacji — „kwit z targu": boczny kupon w kolorze statusu z miniaturą i
 * ilością, treść z ofertą i drugą stroną, na dole akcje zależne od perspektywy.
 */
export const ReservationCard = ({
  reservation: r,
  perspective,
  busyAction = null,
  onShowQr,
  onConfirm,
  onReject,
  onCancel,
  onPickup,
  onReview,
}: ReservationCardProps) => {
  const { t } = useTranslation();
  // Każda akcja w toku blokuje wszystkie przyciski karty; spinner tylko na tej właściwej.
  const busy = busyAction !== null;
  const [mapOpen, setMapOpen] = useState(false);
  const hasPin = r.lat != null && r.lng != null;
  const meta = RESERVATION_STATUS_META[r.status];
  const isFarmer = perspective === 'farmer';
  const active = r.status === 'pending' || r.status === 'confirmed';
  const blockedWarning = isCounterpartyBlocked(perspective, r);
  const hiddenNotice = offerHiddenNotice(perspective, r.status, r.offerHiddenBy);
  // Hook pisania wołany bezwarunkowo (reguły hooków); modal otwiera się tylko z przycisku.
  // W /konto klient jest zalogowany, więc bramka logowania useStartMessage nigdy się nie otwiera.
  const message = useStartMessage(r.offerId);
  // Opinię klient może wystawić dopiero po potwierdzeniu rezerwacji przez rolnika
  // (warunek z dylematu) — confirmed lub fulfilled.
  const canReview = !isFarmer && (r.status === 'confirmed' || r.status === 'fulfilled');

  const thumbSrc = r.offerPhoto ? assetUrl(thumbUrlOf(r.offerPhoto)) : null;

  // Rozpiska ilości po sposobie odbioru (część gotowa / część do zbioru). Suma trafia
  // na boczny kupon (rzut oka „ile"), a poszczególne pozycje pod ofertę.
  const zl = (v: number): string => v.toFixed(2).replace('.', ',');
  const breakdown = [
    r.qtyCrate != null && { key: 'crate', icon: '🧺', qty: r.qtyCrate, price: r.priceCrate },
    r.qtySelfHarvest != null && {
      key: 'selfHarvest',
      icon: '🍂',
      qty: r.qtySelfHarvest,
      price: r.priceSelfHarvest,
    },
  ].filter(Boolean) as { key: string; icon: string; qty: number; price: number | null }[];
  const total = (r.qtyCrate ?? 0) + (r.qtySelfHarvest ?? 0);
  // Suma łączna z zamrożonych cen (tylko pozycje, które mają snapshot ceny). Wiersz „Razem"
  // ma sens dopiero przy ≥2 pozycjach Z ceną — przy jednej kwota jest już w linii pozycji.
  const pricedCount = breakdown.filter((b) => b.price != null).length;
  const grandTotal = breakdown.reduce((s, b) => s + (b.price != null ? b.qty * b.price : 0), 0);

  return (
    <>
    <article
      className={classes.card}
      style={{ '--accent': ACCENT_VAR[meta.color] ?? ACCENT_VAR.forest } as CSSProperties}
    >
      <div className={classes.stub}>
        <div className={classes.thumb}>
          {thumbSrc ? (
            <img src={thumbSrc} alt="" width={40} height={40} style={{ borderRadius: '50%' }} />
          ) : (
            <ShoppingBasket size={20} />
          )}
        </div>
        <span className={classes.qty}>{total}</span>
        <span className={classes.qtyUnit}>{unitNoun(total, r.unitForms, r.unitName)}</span>
      </div>

      <div className={classes.body}>
        {blockedWarning && (
          <Alert color="tomato" variant="light" title={t('account.reservations.blocked.title')}>
            {t('account.reservations.blocked.body')}
          </Alert>
        )}
        {hiddenNotice && (
          <Alert
            color="tomato"
            variant="light"
            icon={<EyeOff size={18} />}
            title={t(`account.reservations.offerHidden.${hiddenNotice.kind}.title` as never)}
          >
            <Stack gap="xs" align="flex-start">
              <Text fz="sm">
                {t(`account.reservations.offerHidden.${hiddenNotice.kind}.body` as never)}
              </Text>
              {hiddenNotice.showMessageButton && (
                <Button
                  size="xs"
                  variant="light"
                  color="forest"
                  radius="md"
                  leftSection={<Mail size={15} />}
                  onClick={message.open}
                >
                  {t('account.reservations.offerHidden.messageFarmer')}
                </Button>
              )}
            </Stack>
          </Alert>
        )}
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Badge color={meta.color} variant="light" radius="sm">
            {t(meta.labelKey as never)}
          </Badge>
          <Text fz="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
            {t(`account.reservations.lastOp.${r.status}` as never)} – {formatDate(r.updatedAt)}
          </Text>
        </Group>

        <h3 className={classes.title} title={r.offerTitle}>
          {r.offerTitle}
        </h3>

        {/* Rozpiska sposobów odbioru — ZAWSZE widoczna (także przy jednym sposobie),
            żeby jasno było, czy to skrzynka czy samozbiór i w jakiej ilości. */}
        <Group gap="md" wrap="wrap">
          {breakdown.map((b) => (
            <Text key={b.key} fz="sm" c="forest.9">
              {b.icon}{' '}
              <Text span fz="xs" c="dimmed">
                {t(`account.reservations.pickup.${b.key}` as never)}:
              </Text>{' '}
              {formatQuantity(b.qty, r.unitForms, r.unitName)}
              {b.price != null && (
                <Text span c="dimmed">
                  {' '}× {zl(b.price)} zł = <Text span fw={600}>{zl(b.qty * b.price)} zł</Text>
                </Text>
              )}
            </Text>
          ))}
        </Group>

        {pricedCount > 1 && (
          <Text fz="sm" fw={700} c="forest.9">
            {t('account.reservations.total')}: {zl(grandTotal)} zł
          </Text>
        )}

        <Group gap={6} wrap="nowrap" c="dimmed">
          {isFarmer ? <User size={14} /> : <Sprout size={14} />}
          <Text fz="sm" truncate>
            {isFarmer ? r.customerName : r.farmName}
          </Text>
        </Group>

        <div className={classes.actions}>
          {/* Klient: podgląd lokalizacji odbioru na mapie (gdy oferta ma pinezkę). */}
          {!isFarmer && hasPin && (
            <Button
              size="xs"
              variant="light"
              color="forest"
              radius="md"
              leftSection={<MapPin size={15} />}
              onClick={() => setMapOpen(true)}
            >
              {t('account.reservations.actions.showMap')}
            </Button>
          )}
          {/* Klient (kolejność: QR → opinia → wycofaj). QR i wycofanie tylko gdy aktywna;
              opinia dopiero po potwierdzeniu rezerwacji (confirmed/fulfilled). */}
          {!isFarmer && active && (
            <Button
              size="xs"
              variant="light"
              color="forest"
              radius="md"
              leftSection={<QrCode size={15} />}
              onClick={() => onShowQr?.(r)}
            >
              {t('account.reservations.actions.showQr')}
            </Button>
          )}
          {canReview && (
            <Button
              size="xs"
              variant="light"
              color="honey"
              radius="md"
              // Paleta honey jest jasna → przyciemniamy sam tekst/ikonę dla czytelności,
              // zachowując delikatne jasne tło wariantu „light".
              styles={{ root: { color: 'var(--mantine-color-honey-9)' } }}
              leftSection={<Star size={15} />}
              onClick={() => onReview?.(r)}
            >
              {t('account.reservations.actions.review')}
            </Button>
          )}
          {!isFarmer && active && (
            <Button
              size="xs"
              variant="light"
              color="tomato"
              radius="md"
              disabled={busy}
              leftSection={<X size={15} />}
              onClick={() => onCancel?.(r.id)}
            >
              {t('account.reservations.actions.cancel')}
            </Button>
          )}

          {/* Rolnik: potwierdzenie/odrzucenie oczekującej, oznaczenie odbioru potwierdzonej. */}
          {isFarmer && r.status === 'pending' && (
            <>
              <Button
                size="xs"
                color="forest.8"
                radius="md"
                loading={busyAction === 'confirm'}
                disabled={busy}
                leftSection={<Check size={15} />}
                onClick={() => onConfirm?.(r.id)}
              >
                {t('account.reservations.actions.confirm')}
              </Button>
              <Button
                size="xs"
                variant="subtle"
                color="tomato"
                radius="md"
                disabled={busy}
                leftSection={<X size={15} />}
                onClick={() => onReject?.(r.id)}
              >
                {t('account.reservations.actions.reject')}
              </Button>
            </>
          )}
          {isFarmer && r.status === 'confirmed' && (
            <Button
              size="xs"
              color="forest.8"
              radius="md"
              loading={busyAction === 'pickup'}
              disabled={busy}
              leftSection={<Check size={15} />}
              onClick={() => onPickup?.(r.id)}
            >
              {t('account.reservations.actions.markPickedUp')}
            </Button>
          )}
        </div>
      </div>
    </article>
    <ReservationMapModal reservation={mapOpen ? r : null} onClose={() => setMapOpen(false)} />
    <MessageModal
      opened={message.opened}
      recipientName={r.farmName ?? ''}
      body={message.body}
      setBody={message.setBody}
      submitting={message.submitting}
      canSubmit={message.canSubmit}
      onClose={message.close}
      onSubmit={message.submit}
    />
    </>
  );
};
