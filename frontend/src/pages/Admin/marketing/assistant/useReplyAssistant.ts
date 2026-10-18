import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { deleteMarketingReply, generateReplies, listMarketingReplies, saveMarketingReply } from '../../../../api/marketing';
import type { MarketingReply, ReplyGoal, ReplySuggestion } from '../../../../types/models';
import { useApiNotify } from '../shared/useApiNotify';
import { useRemote } from '../shared/useRemote';

/** Logika asystenta: tekst posta (wklejony albo z zakładki) → 3 propozycje → kopiuj / zapisz. */
export const useReplyAssistant = () => {
  const { t } = useTranslation();
  const notify = useApiNotify();
  const [params] = useSearchParams();
  // Zakładka „Wyślij do asystenta” przekazuje zaznaczony tekst i adres w parametrach URL.
  const [postText, setPostText] = useState(() => params.get('text') ?? '');
  const [postUrl, setPostUrl] = useState(() => params.get('url') ?? '');
  const [groupId, setGroupId] = useState<number | null>(null);
  const [goal, setGoal] = useState<ReplyGoal>('answer');
  const [suggestions, setSuggestions] = useState<ReplySuggestion[]>([]);
  const [modelLabel, setModelLabel] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const { data: history, reload: loadHistory } = useRemote<MarketingReply[]>(listMarketingReplies, []);

  const validUrl = /^https?:\/\//i.test(postUrl.trim()) ? postUrl.trim() : undefined;

  const generate = useCallback(async () => {
    if (!postText.trim()) return;
    setGenerating(true);
    try {
      const env = await generateReplies({ postText: postText.trim(), postUrl: validUrl, groupId: groupId ?? undefined, goal });
      setSuggestions(env.data?.suggestions ?? []);
      setModelLabel(env.data?.modelLabel ?? null);
    } catch (e) {
      notify.error(e);
    } finally {
      setGenerating(false);
    }
  }, [postText, validUrl, groupId, goal, notify]);

  const editSuggestion = useCallback((index: number, text: string) => {
    setSuggestions((s) => s.map((x, i) => (i === index ? { ...x, text } : x)));
  }, []);

  /** Kopiuje odpowiedź i (jeśli jest adres) otwiera post, żeby wkleić komentarz. */
  const copyAndOpen = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notifications.show({ color: 'green', message: t('admin.marketing.editor.copied') });
    } catch {
      // brak schowka — użytkownik skopiuje ręcznie
    }
    if (validUrl) window.open(validUrl, '_blank', 'noopener,noreferrer');
  }, [validUrl, t]);

  const save = useCallback(async (text: string) => {
    try {
      const env = await saveMarketingReply({ reply: text, postUrl: validUrl, groupId: groupId ?? undefined });
      notify.success(env.message);
      loadHistory();
    } catch (e) {
      notify.error(e);
    }
  }, [validUrl, groupId, notify, loadHistory]);

  const removeHistory = useCallback(async (id: number) => {
    try {
      notify.success((await deleteMarketingReply(id)).message);
      loadHistory();
    } catch (e) {
      notify.error(e);
    }
  }, [notify, loadHistory]);

  return {
    postText, setPostText, postUrl, setPostUrl, groupId, setGroupId, goal, setGoal,
    suggestions, editSuggestion, modelLabel, generating, generate, copyAndOpen, save,
    history, removeHistory,
  };
};
