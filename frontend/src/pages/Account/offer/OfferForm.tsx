import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { useDisclosure } from '@mantine/hooks';
import {
  Alert,
  Anchor,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { Eye, MapPin, Lock } from 'lucide-react';
import { useAuth } from '../../../core/auth/auth';
import { useOfferForm, TITLE_MAX, DESCRIPTION_MAX } from './useOfferForm';
import type { UseOfferFormOptions } from './useOfferForm';
import { OfferDescriptionEditor } from '../../../components/OfferDescriptionEditor';
import { OfferPhotosUploader } from '../../../components/OfferPhotosUploader';
import { OfferCard } from '../../../components/OfferCard';
import { ICON_CRATE, ICON_SELF } from '../../../components/pickupIcons';
import classes from './OfferForm.module.css';

/** Numerowany krok formularza (bąbel + tytuł + treść) — estetyka makiety. */
const Step = ({ no, title, children }: { no: number; title: string; children: ReactNode }) => (
  <section className={classes.step}>
    <div className={classes.stepNo}>{no}</div>
    <div className={classes.stepBody}>
      <h2 className={classes.stepTitle}>{title}</h2>
      {children}
    </div>
  </section>
);

/** Karta wyboru sposobu odbioru (klikalna, ze stanem aktywnym). */
const PickupOption = ({
  active,
  icon,
  label,
  sub,
  onToggle,
}: {
  active: boolean;
  icon: string;
  label: string;
  sub: string;
  onToggle: () => void;
}) => (
  <button
    type="button"
    className={`${classes.pickupOpt} ${active ? classes.pickupOptActive : ''}`}
    aria-pressed={active}
    onClick={onToggle}
  >
    <span className={classes.pickupIco}>{icon}</span>
    <span>
      <strong>{label}</strong>
      <small>{sub}</small>
    </span>
  </button>
);

const zl = <span style={{ fontWeight: 600, color: '#6f8c5a', fontSize: '0.9rem' }}>zł</span>;

// NumberInput.onChange daje number | string (string przy pustym lub niedokończonym
// wpisie, np. „0,"). Normalizujemy do number|null i odrzucamy NaN, żeby do formularza
// (a potem JSON-a) nie trafiła nieprawidłowa wartość. Baza i tak dostaje liczbę z kropką.
const numOrNull = (v: number | string): number | null => {
  if (v === '' || v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

// Limity DŁUGOŚCI wpisu w polach liczbowych (bez licznika). `isAllowed` z react-number-format
// odrzuca wpisy przekraczające limit — działa też przy wklejaniu. Liczymy `formattedValue`
// (to, co widać w polu, np. „99999,99" = 8 znaków).
const PRICE_MAX_CHARS = 8;
const QUANTITY_MAX_CHARS = 6;

export const OfferForm = ({ options }: { options?: UseOfferFormOptions } = {}) => {
  const { t } = useTranslation();
  const params = useParams();
  const { user } = useAuth();
  const offerId = params.id ? Number(params.id) : undefined;
  const { form, categories, units, isPackage, hasLocation, loading, submitting, submittingMode, submit, isEdit, editable } =
    useOfferForm(offerId, options);
  const [previewOpen, preview] = useDisclosure(false);

  // Wspólna etykieta cen zależna od jednostki: „Cena za kilogram", „Cena za sztukę"…
  const unitName = units.find((u) => u.id === form.values.unitId)?.name ?? null;
  const priceLabel = unitName
    ? t('offers.form.fields.price', { unit: unitName })
    : t('offers.form.fields.priceFallback');
  // Dwie ceny obok siebie (na większych ekranach), jedna — pełna szerokość.
  const bothPrices = form.values.pickupCrate && form.values.pickupSelfHarvest;

  if (loading) {
    return (
      <Center py="xl">
        <Loader color="tomato.6" />
      </Center>
    );
  }

  return (
    <Stack gap="lg" maw={720}>
      <div>
        <p className={classes.eyebrow}>
          {isEdit ? t('offers.form.eyebrow.edit') : t('offers.form.eyebrow.new')}
        </p>
        <h1 className={classes.headTitle}>
          {isEdit ? (
            t('offers.form.editTitle')
          ) : (
            <Trans i18nKey="offers.form.titleHtml" components={{ em: <em /> }} />
          )}
        </h1>
        <Text c="dimmed">{t('offers.form.lead')}</Text>
      </div>

      {isEdit && !editable && (
        <Alert color="yellow" variant="light" icon={<Lock size={18} />}>
          {t('offers.form.lockedByReservations')}
        </Alert>
      )}

      <fieldset
        disabled={isEdit && !editable}
        style={{ border: 0, padding: 0, margin: 0, minInlineSize: 'auto', display: 'contents' }}
      >

      {/* Krok 1: Co oferujesz? */}
      <Step no={1} title={t('offers.form.sections.what')}>
        <Stack gap="md">
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md" verticalSpacing="md">
            <TextInput
              // Etykieta z licznikiem po prawej. `maxLength` blokuje też WKLEJANIE > limitu.
              label={
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span>
                    {t('offers.form.fields.title')}
                    <span style={{ color: 'var(--mantine-color-tomato-7)' }}> *</span>
                  </span>
                  <Text
                    component="span"
                    fz="xs"
                    fw={400}
                    c={form.values.title.length >= TITLE_MAX ? 'tomato.7' : 'dimmed'}
                  >
                    {form.values.title.length}/{TITLE_MAX}
                  </Text>
                </span>
              }
              placeholder={t('offers.form.fields.titlePlaceholder')}
              maxLength={TITLE_MAX}
              {...form.getInputProps('title')}
            />
            <Select
              label={t('offers.form.fields.category')}
              placeholder={t('offers.form.fields.categoryPlaceholder')}
              withAsterisk
              allowDeselect={false}
              data={categories.map((c) => ({
                value: String(c.id),
                label: `${c.icon ?? ''} ${c.name}`.trim(),
              }))}
              value={form.values.categoryId ? String(form.values.categoryId) : null}
              onChange={(v) => form.setFieldValue('categoryId', v ? Number(v) : 0)}
              error={form.errors.categoryId}
            />
          </SimpleGrid>
          <div>
            <Text fz="sm" fw={500} mb={4}>
              {t('offers.form.fields.description')}
            </Text>
            <OfferDescriptionEditor
              value={form.values.description ?? ''}
              onChange={(html) => form.setFieldValue('description', html)}
              limit={DESCRIPTION_MAX}
              disabled={isEdit && !editable}
            />
            <span className={classes.hint}>{t('offers.form.hints.description')}</span>
          </div>
        </Stack>
      </Step>

      {/* Krok 2: Zdjęcia */}
      <Step no={2} title={t('offers.form.sections.photos')}>
        <OfferPhotosUploader
          value={form.values.photos}
          onChange={(urls) => form.setFieldValue('photos', urls)}
          disabled={isEdit && !editable}
        />
      </Step>

      {/* Krok 3: Cena i odbiór */}
      <Step no={3} title={t('offers.form.sections.price')}>
        <Stack gap="md">
          <div>
            <p className={classes.miniLabel}>
              {t('offers.form.pickup.question')}
              <span style={{ color: 'var(--mantine-color-tomato-7)' }}> *</span>
            </p>
            <div className={classes.pickup}>
              <PickupOption
                active={form.values.pickupCrate}
                icon={ICON_CRATE}
                label={t('offers.form.pickup.crate.label')}
                sub={t('offers.form.pickup.crate.sub')}
                onToggle={() => form.setFieldValue('pickupCrate', !form.values.pickupCrate)}
              />
              <PickupOption
                active={form.values.pickupSelfHarvest}
                icon={ICON_SELF}
                label={t('offers.form.pickup.selfHarvest.label')}
                sub={t('offers.form.pickup.selfHarvest.sub')}
                onToggle={() =>
                  form.setFieldValue('pickupSelfHarvest', !form.values.pickupSelfHarvest)
                }
              />
            </div>
            {typeof form.errors.pickupCrate === 'string' && (
              <Text c="tomato.7" fz="xs" mt={6}>
                {form.errors.pickupCrate}
              </Text>
            )}
          </div>

          {/* Jednostka PRZED cenami — ich etykieta („Cena za …") zależy od jej wyboru. */}
          <Select
            label={t('offers.form.fields.unit')}
            placeholder={t('offers.form.fields.unitPlaceholder')}
            withAsterisk
            allowDeselect={false}
            data={units.map((u) => ({ value: String(u.id), label: u.name }))}
            value={form.values.unitId ? String(form.values.unitId) : null}
            onChange={(v) => form.setFieldValue('unitId', v ? Number(v) : 0)}
            error={form.errors.unitId}
          />

          {isPackage && (
            <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md" verticalSpacing="md">
              <Select
                label={t('offers.form.fields.packageUnit')}
                placeholder={t('offers.form.fields.packageUnitPlaceholder')}
                allowDeselect={false}
                data={[
                  { value: 'kg', label: t('offers.form.packageUnits.kg') },
                  { value: 'piece', label: t('offers.form.packageUnits.piece') },
                ]}
                value={form.values.packageUnit}
                onChange={(v) => form.setFieldValue('packageUnit', (v as 'kg' | 'piece' | null) ?? null)}
              />
              <NumberInput
                label={t('offers.form.fields.packageAmount')}
                min={0}
                step={0.1}
                decimalScale={2}
                decimalSeparator=","
                allowedDecimalSeparators={[',', '.']}
                value={form.values.packageAmount ?? ''}
                onChange={(v) => form.setFieldValue('packageAmount', numOrNull(v))}
              />
            </SimpleGrid>
          )}

          {/* Ceny w osobnym rzędzie — oba pola mają podpis, więc równają się idealnie. */}
          <SimpleGrid cols={{ base: 1, xs: bothPrices ? 2 : 1 }} spacing="md" verticalSpacing="md">
            {form.values.pickupCrate && (
              <NumberInput
                label={`${ICON_CRATE} ${priceLabel} - ${t('offers.form.fields.priceCrateSuffix')}`}
                withAsterisk
                leftSection={zl}
                min={0}
                step={0.1}
                decimalScale={2}
                decimalSeparator=","
                allowedDecimalSeparators={[',', '.']}
                isAllowed={(vals) => vals.formattedValue.length <= PRICE_MAX_CHARS}
                value={form.values.priceCrate ?? ''}
                onChange={(v) => form.setFieldValue('priceCrate', numOrNull(v))}
                error={form.errors.priceCrate}
              />
            )}
            {form.values.pickupSelfHarvest && (
              <NumberInput
                label={`${ICON_SELF} ${priceLabel} - ${t('offers.form.fields.priceSelfHarvestSuffix')}`}
                withAsterisk
                leftSection={zl}
                min={0}
                step={0.1}
                decimalScale={2}
                decimalSeparator=","
                allowedDecimalSeparators={[',', '.']}
                isAllowed={(vals) => vals.formattedValue.length <= PRICE_MAX_CHARS}
                value={form.values.priceSelfHarvest ?? ''}
                onChange={(v) => form.setFieldValue('priceSelfHarvest', numOrNull(v))}
                error={form.errors.priceSelfHarvest}
              />
            )}
          </SimpleGrid>

          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md" verticalSpacing="md">
            <NumberInput
              label={t('offers.form.fields.quantity')}
              min={0}
              step={0.1}
              decimalScale={2}
              decimalSeparator=","
              allowedDecimalSeparators={[',', '.']}
              isAllowed={(vals) => vals.formattedValue.length <= QUANTITY_MAX_CHARS}
              value={form.values.quantityAvailable ?? ''}
              onChange={(v) => form.setFieldValue('quantityAvailable', numOrNull(v))}
            />
            <NumberInput
              label={t('offers.form.fields.minPurchase')}
              min={0}
              step={0.1}
              decimalScale={2}
              decimalSeparator=","
              allowedDecimalSeparators={[',', '.']}
              isAllowed={(vals) => vals.formattedValue.length <= QUANTITY_MAX_CHARS}
              value={form.values.minPurchase ?? ''}
              onChange={(v) => form.setFieldValue('minPurchase', numOrNull(v))}
            />
          </SimpleGrid>
        </Stack>
      </Step>

      {/* Krok 4: Czas trwania */}
      <Step no={4} title={t('offers.form.sections.duration')}>
        <Select
          description={t('offers.form.hints.duration')}
          allowDeselect={false}
          data={[
            { value: '7', label: t('offers.form.durationOptions.7' as never) },
            { value: '14', label: t('offers.form.durationOptions.14' as never) },
            { value: '30', label: t('offers.form.durationOptions.30' as never) },
          ]}
          value={form.values.durationDays ? String(form.values.durationDays) : null}
          onChange={(v) => form.setFieldValue('durationDays', v ? Number(v) : null)}
        />
      </Step>
      </fieldset>

      {!isEdit && !hasLocation && (
        <Alert color="yellow" variant="light" icon={<MapPin size={18} />}>
          {t('offers.form.locationRequired')}{' '}
          <Anchor component={Link} to="/konto/lokalizacja">
            {t('offers.form.locationRequiredLink')}
          </Anchor>
        </Alert>
      )}
      <Group justify="space-between">
        <Button
          variant="subtle"
          color="forest.9"
          radius="xl"
          leftSection={<Eye size={18} />}
          onClick={preview.open}
        >
          {t('offers.form.preview.cta')}
        </Button>
        <Group>
          {!isEdit && (
            <Button
              variant="default"
              radius="xl"
              loading={submittingMode === 'draft'}
              disabled={submitting}
              onClick={() => void submit(false)}
            >
              {t('offers.form.saveDraft')}
            </Button>
          )}
          <Tooltip label={t('offers.form.locationRequired')} disabled={isEdit || hasLocation}>
            <Button
              color="tomato"
              radius="xl"
              loading={submittingMode === 'publish'}
              disabled={submitting || (!isEdit && !hasLocation) || (isEdit && !editable)}
              onClick={() => void submit(true)}
            >
              {isEdit ? t('offers.form.save') : t('offers.form.publish')}
            </Button>
          </Tooltip>
        </Group>
      </Group>

      <Modal
        opened={previewOpen}
        onClose={preview.close}
        title={t('offers.form.preview.title')}
        centered
        radius="lg"
        size="sm"
      >
        <OfferCard
          inert
          data={{
            title: form.values.title,
            categoryIcon: categories.find((c) => c.id === form.values.categoryId)?.icon ?? null,
            categoryName: categories.find((c) => c.id === form.values.categoryId)?.name ?? null,
            unitName: unitName ?? '',
            packageUnit: form.values.packageUnit,
            packageAmount: form.values.packageAmount,
            pickupCrate: form.values.pickupCrate,
            priceCrate: form.values.priceCrate,
            pickupSelfHarvest: form.values.pickupSelfHarvest,
            priceSelfHarvest: form.values.priceSelfHarvest,
            farmName: user?.farmName ?? user?.displayName ?? null,
            photos: form.values.photos,
            description: form.values.description,
          }}
        />
        <Text c="dimmed" fz="xs" ta="center" mt="sm">
          {t('offers.form.preview.note')}
        </Text>
      </Modal>
    </Stack>
  );
};
