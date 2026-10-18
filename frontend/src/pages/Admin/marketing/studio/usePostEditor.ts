import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import {
  deleteMarketingPost,
  generateMarketingVariants,
  getMarketingPost,
  listMarketingGroups,
  markVariantPublished,
  marketingPostAction,
  saveMarketingVariant,
  updateMarketingPost,
} from '../../../../api/marketing';
import type { MarketingChannel, MarketingGroup, MarketingPost, MarketingPostAction, MarketingPostInput } from '../../../../types/models';
import { composeUrl } from '../shared/channels';
import { useApiNotify } from '../shared/useApiNotify';
import { toPostInput, type PostMetaValues } from './usePostMetaForm';

type Drafts = Partial<Record<MarketingChannel, string>>;

/**
 * Po odświeżeniu posta z API ustala, co pokazać w polach tekstu:
 *  • kanały NIEdotknięte akcją (`touched`): zostaje niezapisana zmiana użytkownika, jeśli jest;
 *  • kanały dotknięte: bierzemy tekst z serwera — CHYBA że użytkownik pisał w trakcie żądania
 *    (szkic różni się od tego, co było w chwili kliknięcia: `sent`), wtedy zostaje jego tekst.
 */
export const mergeDrafts = (
  post: MarketingPost,
  prevPost: MarketingPost | null,
  prevDrafts: Drafts,
  touched: MarketingChannel[] | 'all',
  sent?: Drafts,
): Drafts => {
  const next: Drafts = {};
  for (const v of post.variants) {
    const saved = prevPost?.variants.find((p) => p.channel === v.channel)?.body;
    const draft = prevDrafts[v.channel];
    const isTouched = touched === 'all' || touched.includes(v.channel);
    if (!isTouched) {
      const dirty = draft !== undefined && saved !== undefined && draft !== saved;
      next[v.channel] = dirty ? draft : v.body;
      continue;
    }
    const typedDuringRequest = sent !== undefined && draft !== undefined && draft !== sent[v.channel];
    next[v.channel] = typedDuringRequest ? draft : v.body;
  }
  return next;
};

/**
 * Tylko pola, które realnie się zmieniły (backend cofa akceptację wyłącznie przy zmianie faktów
 * albo kanałów — wysyłanie niezmienionych pól nie może jej unieważniać).
 */
export const changedPostFields = (post: MarketingPost, input: MarketingPostInput): Partial<MarketingPostInput> => {
  const out: Partial<MarketingPostInput> = {};
  if (input.title !== post.title) out.title = input.title;
  if (input.brief !== post.brief) out.brief = input.brief;
  if ((input.linkPath ?? null) !== post.linkPath) out.linkPath = input.linkPath ?? null;
  if ((input.utmCampaign ?? null) !== post.utmCampaign) out.utmCampaign = input.utmCampaign ?? null;
  if ((input.plannedFor ?? null) !== post.plannedFor) out.plannedFor = input.plannedFor ?? null;
  const current = post.variants.map((v) => v.channel).sort().join(',');
  if ([...input.channels].sort().join(',') !== current) out.channels = input.channels;
  return out;
};

/** Logika edytora posta Studia (widok: PostEditorPage + VariantCard). */
export const usePostEditor = (id: number) => {
  const { t } = useTranslation();
  const notify = useApiNotify();
  const navigate = useNavigate();
  const [post, setPost] = useState<MarketingPost | null>(null);
  const [groups, setGroups] = useState<MarketingGroup[]>([]);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [generating, setGenerating] = useState<MarketingChannel | 'all' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmGenerateAll, setConfirmGenerateAll] = useState(false);

  // Poprzednia wersja posta (do wykrycia niezapisanych zmian) — w ref, żeby nie wołać
  // jednego setState wewnątrz drugiego.
  const postRef = useRef<MarketingPost | null>(null);
  const apply = useCallback((next: MarketingPost, touched: MarketingChannel[] | 'all' = 'all', sent?: Drafts) => {
    const prev = postRef.current;
    postRef.current = next;
    setPost(next);
    setDrafts((d) => mergeDrafts(next, prev, d, touched, sent));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [p, g] = await Promise.all([getMarketingPost(id), listMarketingGroups()]);
        if (cancelled) return;
        apply(p);
        setGroups(g);
      } catch {
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, apply]);

  /** Uruchamia akcję z flagą zajętości; zwraca true przy sukcesie (np. do zresetowania formularza). */
  const run = useCallback(async (key: string, fn: () => Promise<void>): Promise<boolean> => {
    setBusy(key);
    try {
      await fn();
      return true;
    } catch (e) {
      notify.error(e);
      return false;
    } finally {
      setBusy(null);
    }
  }, [notify]);

  const saveMeta = useCallback(async (v: PostMetaValues): Promise<boolean> => {
    if (!post) return false;
    const changes = changedPostFields(post, toPostInput(v));
    if (Object.keys(changes).length === 0) return true; // nic się nie zmieniło — nie dotykamy akceptacji
    return run('meta', async () => {
      const env = await updateMarketingPost(id, changes);
      if (env.data) apply(env.data, changes.channels ? 'all' : []);
      notify.success(env.message);
    });
  }, [id, post, run, apply, notify]);

  const generate = useCallback(async (channel?: MarketingChannel) => {
    setConfirmGenerateAll(false);
    setGenerating(channel ?? 'all');
    const requested = channel ? [channel] : (post?.variants.map((v) => v.channel) ?? []);
    const sent = { ...drafts };
    try {
      const env = await generateMarketingVariants(id, channel ? [channel] : undefined);
      if (env.data) {
        // Kanały, których AI nie napisało, zostają nietknięte (z niezapisanymi zmianami).
        const failed = env.data.errors.map((e) => e.channel);
        apply(env.data.post, requested.filter((c) => !failed.includes(c)), sent);
        if (env.data.errors.length > 0) {
          notifications.show({
            color: 'yellow',
            message: t('admin.marketing.editor.generateErrors', {
              channels: env.data.errors.map((e) => t(`admin.marketing.channels.${e.channel}`)).join(', '),
            }),
          });
        } else {
          notify.success(env.message);
        }
      }
    } catch (e) {
      notify.error(e);
    } finally {
      setGenerating(null);
    }
  }, [id, post, drafts, apply, notify, t]);

  const setDraft = useCallback((channel: MarketingChannel, body: string) => {
    setDrafts((d) => ({ ...d, [channel]: body }));
  }, []);

  const saveVariant = useCallback((channel: MarketingChannel, groupId?: number | null) => run(`save-${channel}`, async () => {
    const body = drafts[channel] ?? '';
    const env = await saveMarketingVariant(id, channel, body, groupId);
    // `sent`: jeśli w trakcie zapisu dopisałeś coś jeszcze, nie zginie.
    if (env.data) apply(env.data, [channel], { [channel]: body });
    notify.success(env.message);
  }), [id, drafts, run, apply, notify]);

  const action = useCallback((a: MarketingPostAction) => run(a, async () => {
    const env = await marketingPostAction(id, a);
    if (env.data) apply(env.data, []);
    notify.success(env.message);
  }), [id, run, apply, notify]);

  const markPublished = useCallback((channel: MarketingChannel, url?: string) => run(`pub-${channel}`, async () => {
    const env = await markVariantPublished(id, channel, url?.trim() || undefined);
    if (env.data) apply(env.data, []);
    notify.success(env.message);
    if (channel === 'facebook_group') setGroups(await listMarketingGroups());
  }), [id, run, apply, notify]);

  /** Kopiuje tekst do schowka i otwiera platformę (X / LinkedIn — od razu z tekstem). */
  const copyAndOpen = useCallback(async (channel: MarketingChannel) => {
    const text = drafts[channel] ?? '';
    const variant = post?.variants.find((v) => v.channel === channel);
    const group = groups.find((g) => g.id === variant?.groupId);
    try {
      await navigator.clipboard.writeText(text);
      notifications.show({ color: 'green', message: t('admin.marketing.editor.copied') });
    } catch {
      // Brak dostępu do schowka (np. HTTP) — X/LinkedIn i tak dostaną tekst w adresie.
    }
    const url = composeUrl(channel, text, group?.url);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }, [drafts, post, groups, t]);

  const remove = useCallback(() => run('delete', async () => {
    const env = await deleteMarketingPost(id);
    notify.success(env.message);
    navigate('/admin/studio');
  }), [id, run, notify, navigate]);

  /** „Napisz wszystkie”: przy niezapisanych zmianach najpierw pytamy, czy nadpisać. */
  const generateAll = useCallback(() => {
    const variants = postRef.current?.variants ?? [];
    const anyDirty = variants.some((v) => (drafts[v.channel] ?? v.body) !== v.body);
    if (anyDirty) setConfirmGenerateAll(true);
    else void generate();
  }, [drafts, generate]);

  const derived = useMemo(() => {
    const variants = post?.variants ?? [];
    const dirty = variants.filter((v) => (drafts[v.channel] ?? v.body) !== v.body).map((v) => v.channel);
    const blocked = variants.filter((v) => v.issues.some((i) => i.severity === 'block')).map((v) => v.channel);
    // Publikować można tylko zaakceptowaną treść (po każdej zmianie tekstu wraca do szkicu).
    const approved = post?.status === 'approved';
    const canApprove =
      (post?.status === 'draft' || post?.status === 'review') && variants.length > 0 && blocked.length === 0 && dirty.length === 0;
    return { dirty, blocked, approved, canApprove };
  }, [post, drafts]);

  return {
    post, groups, drafts, loading, notFound, generating, busy,
    saveMeta, generate, generateAll, setDraft, saveVariant, action, markPublished, copyAndOpen,
    confirmDelete, setConfirmDelete, remove, confirmGenerateAll, setConfirmGenerateAll,
    ...derived,
  };
};
