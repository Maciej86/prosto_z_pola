import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Center, Group, Loader, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { DatePickerInput, TimePicker } from '@mantine/dates';
import { OfferDescriptionEditor } from '../../../components/OfferDescriptionEditor';
import { OfferPhotosUploader } from '../../../components/OfferPhotosUploader';
import { ScheduleEditor } from './ScheduleEditor';
import { useEventForm, NAME_MAX, DESCRIPTION_MAX } from './useEventForm';
import type { UseEventFormOptions } from './useEventForm';
import classes from '../offer/OfferForm.module.css';

/** Numerowany krok formularza — estetyka jak w OfferForm (reuse stylów). `required` → gwiazdka. */
const Step = ({
  no,
  title,
  required,
  children,
}: {
  no: number;
  title: string;
  required?: boolean;
  children: ReactNode;
}) => (
  <section className={classes.step}>
    <div className={classes.stepNo}>{no}</div>
    <div className={classes.stepBody}>
      <h2 className={classes.stepTitle}>
        {title}
        {required && <span style={{ color: 'var(--mantine-color-tomato-7)' }}> *</span>}
      </h2>
      {children}
    </div>
  </section>
);

/** Formularz dodawania wydarzenia (widok). Logika (stan + zapis do API) w useEventForm. */
export const EventForm = ({ options }: { options?: UseEventFormOptions } = {}) => {
  const { t } = useTranslation();
  const { form, canAddScheduleItem, addScheduleItem, removeScheduleItem, setScheduleMode, submit, submitting, loadingEdit } =
    useEventForm(options);

  // Dziś (lokalnie) jako minimalna data — blokada wstawiania wydarzeń w przeszłości.
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  if (loadingEdit) {
    return (
      <Center py="xl">
        <Loader color="tomato.6" />
      </Center>
    );
  }

  return (
    <Stack gap="lg" maw={720}>
      <div>
        <p className={classes.eyebrow}>{t('account.events.form.eyebrow')}</p>
        <h1 className={classes.headTitle}>
          <Trans i18nKey="account.events.form.titleHtml" components={{ em: <em /> }} />
        </h1>
        <Text c="dimmed">{t('account.events.form.lead')}</Text>
      </div>

      {/* Krok 1: Podstawy */}
      <Step no={1} title={t('account.events.form.sections.basics')}>
        <Stack gap="md">
          <TextInput
            label={
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>
                  {t('account.events.form.fields.name')}
                  <span style={{ color: 'var(--mantine-color-tomato-7)' }}> *</span>
                </span>
                <Text
                  component="span"
                  fz="xs"
                  fw={400}
                  c={form.values.name.length >= NAME_MAX ? 'tomato.7' : 'dimmed'}
                >
                  {form.values.name.length}/{NAME_MAX}
                </Text>
              </span>
            }
            placeholder={t('account.events.form.fields.namePlaceholder')}
            maxLength={NAME_MAX}
            {...form.getInputProps('name')}
          />
          <div>
            <Text fz="sm" fw={500} mb={4}>
              {t('account.events.form.fields.description')}
              <span style={{ color: 'var(--mantine-color-tomato-7)' }}> *</span>
            </Text>
            <OfferDescriptionEditor
              value={form.values.description}
              onChange={(html) => form.setFieldValue('description', html)}
              limit={DESCRIPTION_MAX}
            />
            {typeof form.errors.description === 'string' && (
              <Text c="tomato.7" fz="xs" mt={4}>
                {form.errors.description}
              </Text>
            )}
          </div>
        </Stack>
      </Step>

      {/* Krok 2: Zdjęcie */}
      <Step no={2} required title={t('account.events.form.sections.photo')}>
        <OfferPhotosUploader
          value={form.values.photos}
          onChange={(urls) => form.setFieldValue('photos', urls)}
          max={1}
          ctaLabel={t('account.events.form.photo.cta')}
          hintText={t('account.events.form.photo.hint')}
        />
        {typeof form.errors.photos === 'string' && (
          <Text c="tomato.7" fz="xs" mt={4}>
            {form.errors.photos}
          </Text>
        )}
      </Step>

      {/* Krok 3: Termin */}
      <Step no={3} title={t('account.events.form.sections.when')}>
        <Stack gap="md">
          <DatePickerInput
            label={t('account.events.form.fields.date')}
            placeholder={t('account.events.form.fields.datePlaceholder')}
            valueFormat="D MMMM YYYY"
            withAsterisk
            // Rolnik: tylko przyszłe daty; admin (tryb moderacji = options) edytuje też historyczne.
            minDate={options ? undefined : today}
            {...form.getInputProps('date')}
          />
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
            <TimePicker
              label={t('account.events.form.fields.timeFrom')}
              withDropdown
              withAsterisk
              format="24h"
              {...form.getInputProps('timeFrom')}
            />
            <TimePicker
              label={t('account.events.form.fields.timeTo')}
              withDropdown
              format="24h"
              {...form.getInputProps('timeTo')}
            />
          </SimpleGrid>
        </Stack>
      </Step>

      {/* Krok 4: Harmonogram */}
      <Step no={4} title={t('account.events.form.sections.schedule')}>
        <ScheduleEditor
          form={form}
          canAdd={canAddScheduleItem}
          onAdd={addScheduleItem}
          onRemove={removeScheduleItem}
          onModeChange={setScheduleMode}
        />
      </Step>

      <Group justify="flex-end">
        <Button component={Link} to={options?.redirectTo ?? '/konto/wydarzenia'} variant="default" radius="xl">
          {t('account.events.form.cancel')}
        </Button>
        <Button color="tomato" radius="xl" loading={submitting} onClick={() => void submit()}>
          {t('account.events.form.save')}
        </Button>
      </Group>
    </Stack>
  );
};
