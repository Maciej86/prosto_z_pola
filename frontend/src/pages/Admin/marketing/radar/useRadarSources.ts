import { useCallback, useState } from 'react';
import { createRadarSource, deleteRadarSource, fetchRadar, listRadarSources, updateRadarSource } from '../../../../api/radar';
import type { RadarSource, RadarSourceInput } from '../../../../types/models';
import { useApiNotify } from '../shared/useApiNotify';
import { useRemote } from '../shared/useRemote';

/** Logika zakładki „Źródła” Radaru: lista, dodawanie, edycja, włączanie, pobranie jednego. */
export const useRadarSources = () => {
  const notify = useApiNotify();
  const { data: sources, reload: load } = useRemote<RadarSource[]>(listRadarSources, []);
  const [editing, setEditing] = useState<RadarSource | 'new' | null>(null);
  const [deleting, setDeleting] = useState<RadarSource | null>(null);
  const [busy, setBusy] = useState(false);
  const [fetchingId, setFetchingId] = useState<number | null>(null);

  const save = useCallback(async (input: RadarSourceInput) => {
    setBusy(true);
    try {
      const env = editing && editing !== 'new' ? await updateRadarSource(editing.id, input) : await createRadarSource(input);
      notify.success(env.message);
      setEditing(null);
      load();
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  }, [editing, load, notify]);

  const toggle = useCallback(async (s: RadarSource) => {
    try {
      await updateRadarSource(s.id, { name: s.name, url: s.url, kind: s.kind, enabled: !s.enabled });
      load();
    } catch (e) {
      notify.error(e);
    }
  }, [load, notify]);

  const fetchOne = useCallback(async (s: RadarSource) => {
    setFetchingId(s.id);
    try {
      await fetchRadar(s.id);
      load();
    } catch (e) {
      notify.error(e);
    } finally {
      setFetchingId(null);
    }
  }, [load, notify]);

  const confirmDelete = useCallback(async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      notify.success((await deleteRadarSource(deleting.id)).message);
      setDeleting(null);
      load();
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  }, [deleting, load, notify]);

  return { sources, editing, setEditing, deleting, setDeleting, busy, save, toggle, fetchOne, fetchingId, confirmDelete };
};
