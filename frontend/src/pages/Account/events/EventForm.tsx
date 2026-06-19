import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Group, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { DatePickerInput, TimePicker } from '@mantine/dates';
import { OfferDescriptionEditor } from '../../../components/OfferDescriptionEditor';
import { OfferPhotosUploader } from '../../../components/OfferPhotosUploader';
import { ScheduleEditor } from './ScheduleEditor';
import { useEventForm, NAME_MAX, DESCRIPTION_MAX } from './useEventForm';
import classes from '../offer/OfferForm.module.css';

/** Numerowany krok formularza — estetyka jak w OfferForm (reuse stylów). */
const Step = ({ no, title, children }: { no: number; title: string; children: ReactNode }) => (
  <section className={classes.step}>
    <div className={classes.stepNo}>{no}</div>
    <div className={classes.stepBody}>
      <h2 className={classes.stepTitle}>{title}</h2>
      {children}
    </div>
  </section>
);

/** Formularz dodawania wydarzenia (widok). Logika (stan + zapis do API) w useEventForm. */
export const EventForm = () => {
  const { t } = useTranslation();
  const { form, canAddScheduleItem, addScheduleItem, removeScheduleItem, setScheduleMode, submit, submitting } =
    useEventForm();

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
                {t('account.events.form.fields.name')}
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
            </Text>
            <OfferDescriptionEditor
              value={form.values.description}
              onChange={(html) => form.setFieldValue('description', html)}
              limit={DESCRIPTION_MAX}
            />
          </div>
        </Stack>
      </Step>

      {/* Krok 2: Zdjęcie */}
      <Step no={2} title={t('account.events.form.sections.photo')}>
        <OfferPhotosUploader
          value={form.values.photos}
          onChange={(urls) => form.setFieldValue('photos', urls)}
          max={1}
          ctaLabel={t('account.events.form.photo.cta')}
          hintText={t('account.events.form.photo.hint')}
        />
      </Step>

      {/* Krok 3: Termin */}
      <Step no={3} title={t('account.events.form.sections.when')}>
        <Stack gap="md">
          <DatePickerInput
            label={t('account.events.form.fields.date')}
            placeholder={t('account.events.form.fields.datePlaceholder')}
            valueFormat="D MMMM YYYY"
            {...form.getInputProps('date')}
          />
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
            <TimePicker
              label={t('account.events.form.fields.timeFrom')}
              withDropdown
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
        <Button component={Link} to="/konto/wydarzenia" variant="default" radius="xl">
          {t('account.events.form.cancel')}
        </Button>
        <Button color="tomato" radius="xl" loading={submitting} onClick={() => void submit()}>
          {t('account.events.form.save')}
        </Button>
      </Group>
    </Stack>
  );
};
