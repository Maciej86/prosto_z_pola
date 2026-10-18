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
import type { MarketingChannel, MarketingGroup, MarketingPost, MarketingPostAction } from '../../../../types/models';
import { composeUrl } from '../shared/channels';
import { useApiNotify } from '../shared/useApiNotify';
import { toPostInput, type PostMetaValues } from './usePostMetaForm';

type Drafts = Partial<Record<MarketingChannel, string>>;

/**
 * Po odświeżeniu posta z API: nadpisz szkice tekstów, ALE zachowaj niezapisane zmiany
 * w kanałach, których ta akcja nie dotyczyła (np. ponowne generowanie jednego kanału).
 */
export const mergeDrafts = (
  post: MarketingPost,
  prevPost: MarketingPost | null,
  prevDrafts: Drafts,
  touched: MarketingChannel[] | 'all',
): Drafts => {
  const next: Drafts = {};
  for (const v of post.variants) {
    const saved = prevPost?.variants.find((p) => p.channel === v.channel)?.body;
    const draft = prevDrafts[v.channel];
    const dirty = draft !== undefined && saved !== undefined && draft !== saved;
    const isTouched = touched === 'all' || touched.includes(v.channel);
    next[v.channel] = dirty && !isTouched ? draft : v.body;
  }
  return next;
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

  // Poprzednia wersja posta (do wykrycia niezapisanych zmian) — w ref, żeby nie wołać
  // jednego setState wewnątrz drugiego.
  const postRef = useRef<MarketingPost | null>(null);
  const apply = useCallback((next: MarketingPost, touched: MarketingChannel[] | 'all' = 'all') => {
    const prev = postRef.current;
    postRef.current = next;
    setPost(next);
    setDrafts((d) => mergeDrafts(next, prev, d, touched));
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

  const run = useCallback(async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(null);
    }
  }, [notify]);

  const saveMeta = useCallback((v: PostMetaValues) => run('meta', async () => {
    const env = await updateMarketingPost(id, toPostInput(v));
    if (env.data) apply(env.data, []);
    notify.success(env.message);
  }), [id, run, apply, notify]);

  const generate = useCallback(async (channel?: MarketingChannel) => {
    setGenerating(channel ?? 'all');
    try {
      const env = await generateMarketingVariants(id, channel ? [channel] : undefined);
      if (env.data) {
        apply(env.data.post, channel ? [channel] : 'all');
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
  }, [id, apply, notify, t]);

  const setDraft = useCallback((channel: MarketingChannel, body: string) => {
    setDrafts((d) => ({ ...d, [channel]: body }));
  }, []);

  const saveVariant = useCallback((channel: MarketingChannel, groupId?: number | null) => run(`save-${channel}`, async () => {
    const env = await saveMarketingVariant(id, channel, drafts[channel] ?? '', groupId);
    if (env.data) apply(env.data, [channel]);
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

  const derived = useMemo(() => {
    const variants = post?.variants ?? [];
    const dirty = variants.filter((v) => (drafts[v.channel] ?? v.body) !== v.body).map((v) => v.channel);
    const blocked = variants.filter((v) => v.issues.some((i) => i.severity === 'block')).map((v) => v.channel);
    const approved = post?.status === 'approved' || post?.status === 'published';
    const canApprove =
      (post?.status === 'draft' || post?.status === 'review') && variants.length > 0 && blocked.length === 0 && dirty.length === 0;
    return { dirty, blocked, approved, canApprove };
  }, [post, drafts]);

  return {
    post, groups, drafts, loading, notFound, generating, busy,
    saveMeta, generate, setDraft, saveVariant, action, markPublished, copyAndOpen,
    confirmDelete, setConfirmDelete, remove,
    ...derived,
  };
};
