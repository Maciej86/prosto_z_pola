import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Group, Modal, NumberInput, Stack, Text } from '@mantine/core';
import { Sprout } from 'lucide-react';
import type { PublicOffer } from '../../types/models';
import { unitNoun } from '../../core/format/units';

interface MethodState {
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  qty: number | ''; // '' = pole chwilowo puste (klient kasuje, by wpisać nową wartość)
  setQty: (q: number | '') => void;
}

/**
 * Wiersz jednego sposobu odbioru. Gdy oferta ma OBA sposoby (`toggleable`), pokazujemy
 * checkbox włączający dany sposób; gdy tylko jeden — samo pole ilości (zawsze aktywne).
 */
const MethodRow = ({
  label,
  unit,
  toggleable,
  state,
}: {
  label: string;
  unit: string;
  toggleable: boolean;
  state: MethodState;
}) => (
  <Group align="flex-end" gap="sm" wrap="nowrap">
    {toggleable && (
      <Checkbox
        color="forest"
        checked={state.enabled}
        onChange={(e) => state.setEnabled(e.currentTarget.checked)}
        mb={8}
      />
    )}
    <NumberInput
      style={{ flex: 1 }}
      label={`${label} (${unit})`}
      min={1}
      max={9999}
      allowDecimal={false}
      disabled={toggleable && !state.enabled}
      value={state.qty}
      onChange={(v) => state.setQty(typeof v === 'number' ? v : '')}
    />
  </Group>
);

export const ReserveModal = ({
  offer,
  methods,
  crate,
  self,
  canSubmit,
  submitting,
  onClose,
  onSubmit,
}: {
  offer: PublicOffer | null;
  methods: { hasCrate: boolean; hasSelf: boolean; both: boolean };
  crate: MethodState;
  self: MethodState;
  canSubmit: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      opened={offer !== null}
      onClose={onClose}
      title={t('browse.reserve.title')}
      centered
      radius="lg"
      size="sm"
      styles={{
        content: { overflow: 'hidden' },
        header: {
          // Ten sam leśny gradient co w modalu sprzedawcy.
          background:
            'radial-gradient(420px 200px at 86% -30%, rgba(224,162,25,0.32), transparent 70%), ' +
            'radial-gradient(360px 220px at 12% 120%, rgba(111,140,90,0.4), transparent 70%), ' +
            '#21402c',
          padding: '18px 22px',
        },
        title: {
          fontFamily: "'Fraunces', Georgia, serif",
          fontWeight: 600,
          fontSize: '1.25rem',
          color: '#e0a219', // honey
        },
        close: { color: '#fbf8f0' },
      }}
    >
      {offer && (
        <Stack gap="md">
          <div>
            <Text ff="'Fraunces', Georgia, serif" fz={18} fw={600} c="forest.9">
              {offer.title}
            </Text>
            {offer.farmName && (
              <Group gap={6} c="dimmed" mt={2}>
                <Sprout size={14} />
                <Text fz="sm">{offer.farmName}</Text>
              </Group>
            )}
          </div>

          {methods.both && (
            <Text fz="sm" c="dimmed">
              {t('browse.reserve.bothHint')}
            </Text>
          )}

          {methods.hasCrate && (
            <MethodRow
              label={t('browse.reserve.crate')}
              unit={unitNoun(2, offer.unitForms, offer.unitName)}
              toggleable={methods.both}
              state={crate}
            />
          )}
          {methods.hasSelf && (
            <MethodRow
              label={t('browse.reserve.selfHarvest')}
              unit={unitNoun(2, offer.unitForms, offer.unitName)}
              toggleable={methods.both}
              state={self}
            />
          )}

          <Text fz="xs" c="dimmed">
            {t('browse.reserve.hint')}
          </Text>

          <Group justify="flex-end" mt="xs">
            <Button variant="default" radius="xl" disabled={submitting} onClick={onClose}>
              {t('browse.reserve.cancel')}
            </Button>
            <Button
              color="forest.8"
              radius="xl"
              loading={submitting}
              disabled={!canSubmit}
              onClick={onSubmit}
            >
              {t('browse.reserve.submit')}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
};
