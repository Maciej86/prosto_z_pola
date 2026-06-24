import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { useTk } from '../../../core/i18n/useTk';
import {
  getCategories,
  getUnits,
  getMyOffer,
  createOffer,
  updateOffer,
} from '../../../api/offers';
import { getLocation } from '../../../api/location';
import type { Category, Unit, OfferInput, OfferDetail } from '../../../types/models';

// Limity pól oferty — współdzielone z widokiem (maxLength inputu + liczniki znaków).
// Tytuł: czysty tekst. Opis: liczony jako TEKST (CharacterCount w edytorze).
export const TITLE_MAX = 40;
export const DESCRIPTION_MAX = 1000;

const EMPTY: OfferInput = {
  title: '',
  categoryId: 0,
  unitId: 0,
  description: null,
  packageUnit: null,
  packageAmount: null,
  pickupCrate: true,
  priceCrate: null,
  pickupSelfHarvest: false,
  priceSelfHarvest: null,
  quantityAvailable: null,
  minPurchase: null,
  durationDays: 14,
  photos: [],
};

/**
 * Logika formularza oferty (widok: OfferForm). Ładuje słowniki (kategorie,
 * jednostki); w trybie edycji dociąga ofertę. `submit(publish)` tworzy lub edytuje
 * i wraca na listę. Błędy pól z backendu mapujemy na pola formularza.
 */
export interface UseOfferFormOptions {
  // Wczytanie oferty do edycji ZAMIAST getMyOffer (admin: trasa bez guardu właściciela).
  onLoadOverride?: (id: number) => Promise<OfferDetail>;
  onSubmitOverride?: (id: number, input: OfferInput) => Promise<{ id: number }>;
  redirectTo?: string;
}

export const useOfferForm = (offerId?: number, options?: UseOfferFormOptions) => {
  const { t, tk } = useTk();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [editable, setEditable] = useState(true);
  // Czy rolnik ma ustawioną lokalizację — gate publikacji nowej oferty (backend wymusza to twardo).
  const [hasLocation, setHasLocation] = useState(false);
  // Który wariant zapisu trwa: szkic / publikacja / żaden. Pozwala pokazać loader
  // tylko na klikniętym przycisku, a drugi jedynie zablokować.
  const [submittingMode, setSubmittingMode] = useState<'draft' | 'publish' | null>(null);
  const submitting = submittingMode !== null;

  const form = useForm<OfferInput>({
    mode: 'controlled',
    initialValues: EMPTY,
    validate: {
      title: (v) =>
        v.trim().length < 2
          ? t('offers.form.errors.titleMin')
          : v.length > TITLE_MAX
            ? t('offers.form.errors.titleMax')
            : null,
      categoryId: (v) => (v > 0 ? null : t('offers.form.errors.categoryRequired')),
      unitId: (v) => (v > 0 ? null : t('offers.form.errors.unitRequired')),
    },
  });

  // Słowniki + (opcjonalnie) oferta do edycji — inline w efekcie, setState po await.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [cats, uns, loc] = await Promise.all([
          getCategories(),
          getUnits(),
          // Lokalizacja nie jest krytyczna dla załadowania formularza — błąd nie wywala
          // całego loadu; brak/niepowodzenie → bramka publikacji domyślnie zamknięta.
          getLocation().catch(() => null),
        ]);
        if (cancelled) return;
        setCategories(cats);
        setUnits(uns);
        setHasLocation(loc != null && loc.lat !== null && loc.lng !== null);
        if (offerId) {
          const offer = await (options?.onLoadOverride ?? getMyOffer)(offerId);
          if (cancelled) return;
          // odrzucamy id/status/editable — formularz trzyma tylko pola OfferInput
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { id: _id, status: _status, editable: ed, ...values } = offer;
          setEditable(ed);
          form.setValues(values);
        } else {
          // Nowa oferta: domyślnie „za kilogram" (najczęstsza jednostka).
          const kg = uns.find((u) => u.slug === 'kg') ?? uns[0];
          if (kg) form.setFieldValue('unitId', kg.id);
        }
      } catch (e) {
        if (!cancelled) {
          notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerId]);

  const selectedUnit = units.find((u) => u.id === form.values.unitId) ?? null;
  const isPackage = selectedUnit?.isPackage ?? false;

  // Walidacja pól wymaganych TYLKO przy publikacji (sposób odbioru + ceny). Ustawia błędy
  // przy polach (styl jak w wydarzeniach — komunikaty zamiast blokady przycisku). Szkic
  // ich nie wymaga. Zwraca true, gdy wszystko OK.
  const validatePublishFields = (): boolean => {
    const v = form.values;
    let ok = true;
    if (!v.pickupCrate && !v.pickupSelfHarvest) {
      form.setFieldError('pickupCrate', t('offers.form.errors.pickupRequired'));
      ok = false;
    }
    if (v.pickupCrate && !(v.priceCrate != null && v.priceCrate > 0)) {
      form.setFieldError('priceCrate', t('offers.form.errors.priceRequired'));
      ok = false;
    }
    if (v.pickupSelfHarvest && !(v.priceSelfHarvest != null && v.priceSelfHarvest > 0)) {
      form.setFieldError('priceSelfHarvest', t('offers.form.errors.priceRequired'));
      ok = false;
    }
    return ok;
  };

  const submit = async (publish: boolean) => {
    // Reguły bazowe (tytuł/kategoria/jednostka — też dla szkicu), potem przy publikacji
    // pola odbioru/cen. form.validate() czyści wcześniejsze błędy, więc publikacyjne PO nim.
    const baseInvalid = form.validate().hasErrors;
    const publishInvalid = publish ? !validatePublishFields() : false;
    if (baseInvalid || publishInvalid) return;
    setSubmittingMode(publish ? 'publish' : 'draft');
    const input: OfferInput = {
      ...form.values,
      // jednostka niebędąca opakowaniem → czyścimy pola opakowania
      packageUnit: isPackage ? form.values.packageUnit : null,
      packageAmount: isPackage ? form.values.packageAmount : null,
    };
    try {
      if (offerId && options?.onSubmitOverride) {
        await options.onSubmitOverride(offerId, input);
      } else {
        const res = offerId ? await updateOffer(offerId, input) : await createOffer(input, publish);
        const msg = tk(res.message);
        if (msg) notifications.show({ color: 'green', message: msg });
        // Oferta zapisana, ale zdjęcia nie — nieblokujące ostrzeżenie (backend: photosFailed).
        if (res.data?.photosFailed) {
          notifications.show({ color: 'orange', message: tk('api.offers.photosFailed') });
        }
      }
      navigate(options?.redirectTo ?? '/konto/oferty');
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        e.fields.forEach((f) => form.setFieldError(f.path as keyof OfferInput, tk(f.message)));
      } else if (e instanceof ApiError) {
        notifications.show({ color: 'red', message: tk(e.message) });
      } else {
        notifications.show({ color: 'red', message: t('api.server.error') });
      }
    } finally {
      setSubmittingMode(null);
    }
  };

  return {
    form,
    categories,
    units,
    isPackage,
    hasLocation,
    loading,
    submitting,
    submittingMode,
    submit,
    isEdit: Boolean(offerId),
    editable,
  };
};
