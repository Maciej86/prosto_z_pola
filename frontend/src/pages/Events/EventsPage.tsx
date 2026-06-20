import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Center, Drawer, Loader } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { MapPin, SlidersHorizontal } from 'lucide-react';
import { useEventCatalog } from './useEventCatalog';
import { useGeoPoint } from '../Offers/useGeoPoint';
import { HeroSearchBar } from '../Offers/HeroSearchBar';
import { EventsFilters } from './EventsFilters';
import { fromAppliedEvents } from './eventFilterDraft';
import { isDefaultStatuses } from './eventCatalogParams';
import { EventCard } from '../../components/EventCard/EventCard';
import { LoadMoreButton } from '../../components/LoadMoreButton';
import classes from '../Offers/OffersPage.module.css';

// Widok publicznego katalogu wydarzeń (/wydarzenia) — tylko prezentacja. Logika w hookach:
// useEventCatalog (lista + URL), useGeoPoint (punkt odniesienia, reużyty z katalogu ofert).
export const EventsPage = () => {
  const { t } = useTranslation();
  const { applied, items, loading, loadingMore, error, hasMore, loadMore, apply } =
    useEventCatalog();
  const geo = useGeoPoint(applied, apply);
  const [drawerOpen, drawer] = useDisclosure(false);

  // Stan roboczy filtrów — jeden, współdzielony przez panel desktop i mobilną szufladę.
  // Re-synchronizacja z `applied` (URL) przy każdej jego zmianie (wzorzec „derived state").
  const [prevApplied, setPrevApplied] = useState(applied);
  const [pending, setPending] = useState(() => fromAppliedEvents(applied));
  if (prevApplied !== applied) {
    setPrevApplied(applied);
    setPending(fromAppliedEvents(applied));
  }

  const submitHero = (qVal: string, locVal: string) => {
    apply({ q: qVal || null });
    void geo.submitText(locVal);
  };

  const applyFilters = () => {
    apply({
      status: isDefaultStatuses(pending.statuses) ? null : pending.statuses.join(','),
      from: pending.from || null,
      to: pending.to || null,
      km: pending.km ? String(pending.km) : null,
    });
    drawer.close();
  };

  const clearFilters = () => apply({ status: null, from: null, to: null, km: null });

  // Czy zawężamy wynik jakimkolwiek filtrem? Decyduje o treści pustego stanu.
  const isFiltered =
    !!applied.q ||
    !isDefaultStatuses(applied.statuses) ||
    applied.from !== '' ||
    applied.to !== '' ||
    applied.km !== null;

  return (
    <>
      {/* HERO + wyszukiwarka */}
      <section className={classes.hero}>
        <span className={classes.blob} aria-hidden />
        <div className={classes.heroInner}>
          <p className={classes.eyebrow}>{t('events.hero.eyebrow')}</p>
          <h1 className={classes.title}>
            <Trans i18nKey="events.hero.titleHtml" components={{ em: <em /> }} />
          </h1>

          <HeroSearchBar
            key={`${applied.q}\0${applied.loc}`}
            initialQ={applied.q}
            initialLoc={applied.loc}
            resolving={geo.resolving}
            suggestions={geo.suggestions}
            suggLoading={geo.suggLoading}
            onSubmit={submitHero}
            onLocInput={geo.suggest}
            onSelectPlace={geo.selectPlace}
            onClearQuery={() => apply({ q: null })}
            onClearLocation={() => geo.clearLocation()}
            searchPlaceholder={t('events.hero.searchPlaceholder')}
            locationPlaceholder={t('events.hero.locationPlaceholder')}
          />

          <div className={classes.heroMeta}>
            <button type="button" className={classes.gpsBtn} onClick={geo.setFromGps}>
              <MapPin size={14} /> {t('browse.hero.useMyLocation')}
            </button>
            <p className={classes.searchHint}>{t('browse.hero.locationHint')}</p>
          </div>
        </div>
      </section>

      {/* Filtry + wyniki */}
      <div className={classes.browse}>
        <aside className={classes.aside}>
          <EventsFilters
            pending={pending}
            setPending={setPending}
            hasPoint={applied.point !== null}
            applying={loading}
            onApply={applyFilters}
            onClear={clearFilters}
          />
        </aside>

        <section>
          <div className={classes.resultsBar}>
            <p className={classes.resultsCount}>
              <strong>{items.length}</strong> {t('events.results.countSuffix')}
            </p>
            <div className={classes.resultsTools}>
              <button type="button" className={classes.filtersOpenBtn} onClick={drawer.open}>
                <SlidersHorizontal size={16} />
                {t('events.filters.open')}
              </button>
            </div>
          </div>

          {loading && (
            <Center py="xl">
              <Loader color="forest" />
            </Center>
          )}

          {!loading && error && (
            <Alert color="tomato" variant="light">
              {t('events.error')}
            </Alert>
          )}

          {!loading && !error && items.length === 0 && (
            <Alert color="honey" variant="light">
              {t(isFiltered ? 'events.emptyFiltered' : 'events.empty')}
            </Alert>
          )}

          {!loading && !error && items.length > 0 && (
            <div className={classes.cards}>
              {items.map((ev) => (
                <EventCard key={ev.id} event={ev} showOrganizer />
              ))}
            </div>
          )}

          <LoadMoreButton
            hasMore={hasMore}
            loading={loadingMore}
            onClick={loadMore}
            label={t('browse.loadMore')}
          />
        </section>
      </div>

      {/* Szuflada filtrów na mobile */}
      <Drawer
        opened={drawerOpen}
        onClose={drawer.close}
        position="right"
        size="280px"
        title={t('events.filters.title')}
        radius={0}
      >
        <EventsFilters
          pending={pending}
          setPending={setPending}
          hasPoint={applied.point !== null}
          applying={loading}
          bare
          onApply={applyFilters}
          onClear={clearFilters}
        />
      </Drawer>
    </>
  );
};
