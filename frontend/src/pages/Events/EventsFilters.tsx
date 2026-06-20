import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { SlidersHorizontal } from 'lucide-react';
import dayjs from 'dayjs';
import type { EventStatus } from '../Account/events/eventStatus';
import { hasAnyEventFilter, type EventPendingState } from './eventFilterDraft';
import { DATE_PRESETS, matchPreset, presetRange } from './eventDatePresets';
import classes from '../Offers/OffersPage.module.css';

const DISTANCES = [10, 25, 50, 100] as const;
const STATUS_OPTIONS: EventStatus[] = ['ongoing', 'upcoming', 'ended'];

/**
 * Panel filtrów katalogu wydarzeń — STEROWANY (stan roboczy `pending` trzyma EventsPage).
 * Status = checkboxy (Obecne/Nadchodzące/Zakończone). Termin = zakres dat + presety
 * (aktywność presetu derywowana z bieżącego zakresu). Odległość aktywna tylko z punktem.
 */
export const EventsFilters = ({
  pending,
  setPending,
  hasPoint,
  applying = false,
  bare = false,
  onApply,
  onClear,
}: {
  pending: EventPendingState;
  setPending: Dispatch<SetStateAction<EventPendingState>>;
  hasPoint: boolean;
  applying?: boolean;
  bare?: boolean;
  onApply: () => void;
  onClear: () => void;
}) => {
  const { t } = useTranslation();
  const active = hasAnyEventFilter(pending);
  // „Dziś” stabilne na czas życia panelu (filtr po dniu nie potrzebuje rozdzielczości sekund);
  // aktywny preset derywujemy z zakresu — bez tego oba liczyłyby się przy każdym renderze.
  const today = useMemo(() => dayjs(), []);
  const activePreset = useMemo(
    () => matchPreset(pending.from, pending.to, today),
    [pending.from, pending.to, today],
  );

  const toggleStatus = (s: EventStatus) =>
    setPending((p) => ({
      ...p,
      statuses: p.statuses.includes(s)
        ? p.statuses.filter((x) => x !== s)
        : [...p.statuses, s],
    }));

  const clickPreset = (id: (typeof DATE_PRESETS)[number]) =>
    setPending((p) => {
      // toggle: klik w aktywny preset czyści datę
      if (activePreset === id) return { ...p, from: '', to: '' };
      const r = presetRange(id, today);
      return { ...p, from: r.from, to: r.to };
    });

  return (
    <div className={`${classes.filters} ${bare ? classes.filtersBare : ''}`}>
      {!bare && (
        <div className={classes.filtersHead}>
          <h2>{t('events.filters.title')}</h2>
          <button type="button" className={classes.filtersClear} onClick={onClear}>
            {t('events.filters.clear')}
          </button>
        </div>
      )}

      {/* Status — checkboxy (Obecne/Nadchodzące/Zakończone) */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('events.filters.status.label')}</h3>
        {STATUS_OPTIONS.map((s) => (
          <label key={s} className={classes.fcheck}>
            <input
              type="checkbox"
              checked={pending.statuses.includes(s)}
              onChange={() => toggleStatus(s)}
            />
            <span>{t(`account.events.filter.${s}`)}</span>
          </label>
        ))}
      </div>

      {/* Termin — zakres dat + presety */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('events.filters.dateRange.label')}</h3>
        <div className={`${classes.seg} ${classes.segChips}`}>
          {DATE_PRESETS.map((id) => (
            <button
              key={id}
              type="button"
              className={`${classes.segOpt} ${activePreset === id ? classes.segOptActive : ''}`}
              onClick={() => clickPreset(id)}
            >
              {t(`events.filters.dateRange.presets.${id}`)}
            </button>
          ))}
        </div>
        <DatePickerInput
          type="range"
          mt="xs"
          clearable
          valueFormat="D MMM YYYY"
          placeholder={t('events.filters.dateRange.placeholder')}
          value={[pending.from || null, pending.to || null]}
          onChange={([from, to]) =>
            setPending((p) => ({ ...p, from: from ?? '', to: to ?? '' }))
          }
        />
      </div>

      {/* Odległość — aktywna tylko z punktem odniesienia */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('events.filters.distance.label')}</h3>
        {hasPoint ? (
          <div className={classes.seg}>
            {DISTANCES.map((d) => (
              <button
                key={d}
                type="button"
                className={`${classes.segOpt} ${pending.km === d ? classes.segOptActive : ''}`}
                onClick={() => setPending((p) => ({ ...p, km: p.km === d ? null : d }))}
              >
                {t(`events.filters.distance.options.${d}` as never)}
              </button>
            ))}
          </div>
        ) : (
          <p className={classes.distanceHint}>{t('events.filters.distance.needLocation')}</p>
        )}
      </div>

      <Button
        fullWidth
        size="md"
        color="forest.8"
        radius="md"
        mt="md"
        leftSection={<SlidersHorizontal size={18} />}
        loading={applying && active}
        disabled={!active}
        onClick={onApply}
      >
        {t('events.filters.apply')}
      </Button>

      {bare && active && (
        <Button fullWidth variant="subtle" color="tomato" radius="md" mt="xs" onClick={onClear}>
          {t('events.filters.clear')}
        </Button>
      )}
    </div>
  );
};
