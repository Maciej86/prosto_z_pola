import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { createMarketingPost } from '../../../../api/marketing';
import { createPostFromRadarItem, fetchRadar, listOwnEvents, listRadarItems, setRadarItemStatus } from '../../../../api/radar';
import type { OwnEvent, RadarItem, RadarItemStatus, RadarRunResult } from '../../../../types/models';
import { useApiNotify } from '../shared/useApiNotify';
import { useRemote } from '../shared/useRemote';

/** Podsumowanie przebiegu radaru do powiadomienia: ile nowych, ile źródeł z błędem. */
export const summarizeRun = (results: RadarRunResult[]) => ({
  found: results.reduce((n, r) => n + r.found, 0),
  failed: results.filter((r) => r.status !== 'ok').length,
});

/** Logika zakładek „Wydarzenia” i „Nasze wydarzenia” Radaru. */
export const useRadar = () => {
  const { t } = useTranslation();
  const notify = useApiNotify();
  const navigate = useNavigate();
  const [status, setStatus] = useState<RadarItemStatus>('new');
  const fetcher = useCallback(async () => {
    const [items, own] = await Promise.all([listRadarItems(status), listOwnEvents()]);
    return { items, own };
  }, [status]);
  const { data, setData, loading, reload: load } = useRemote<{ items: RadarItem[]; own: OwnEvent[] }>(fetcher, { items: [], own: [] });
  const { items, own } = data;
  const [fetching, setFetching] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const fetchNow = useCallback(async () => {
    setFetching(true);
    try {
      const env = await fetchRadar();
      const s = summarizeRun(env.data ?? []);
      notifications.show({
        color: s.failed > 0 ? 'yellow' : 'green',
        message: t('admin.marketing.radar.fetchResult', { found: s.found, failed: s.failed }),
      });
      load();
    } catch (e) {
      notify.error(e);
    } finally {
      setFetching(false);
    }
  }, [load, notify, t]);

  const setItemStatus = useCallback(async (item: RadarItem, next: RadarItemStatus) => {
    setBusyId(item.id);
    try {
      await setRadarItemStatus(item.id, next);
      setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== item.id) }));
    } catch (e) {
      notify.error(e);
    } finally {
      setBusyId(null);
    }
  }, [notify, setData]);

  const postFromItem = useCallback(async (item: RadarItem) => {
    setBusyId(item.id);
    try {
      const env = await createPostFromRadarItem(item.id);
      if (env.data) navigate(`/admin/studio/${env.data.id}`);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusyId(null);
    }
  }, [navigate, notify]);

  /** Post o NASZYM wydarzeniu — fakty z aplikacji, link prowadzi na stronę wydarzenia. */
  const postFromOwn = useCallback(async (ev: OwnEvent) => {
    try {
      const env = await createMarketingPost({
        title: t('admin.marketing.radar.ownPostTitle', { title: ev.title }).slice(0, 160),
        brief: t('admin.marketing.radar.ownPostBrief', { title: ev.title, date: ev.eventDate, organizer: ev.organizer }),
        linkPath: `/wydarzenia/${ev.id}`,
        plannedFor: null,
        channels: ['facebook_page', 'instagram', 'facebook_group'],
      });
      if (env.data) navigate(`/admin/studio/${env.data.id}`);
    } catch (e) {
      notify.error(e);
    }
  }, [navigate, notify, t]);

  return { status, setStatus, items, own, loading, fetching, fetchNow, busyId, setItemStatus, postFromItem, postFromOwn };
};
