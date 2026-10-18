import { useCallback, useState } from 'react';
import { deleteAiModel, listAiModels, reorderAiModels, testAiModel, updateAiModel } from '../../../../api/ai';
import type { AiModel, AiTestResult } from '../../../../types/models';
import { useApiNotify } from '../shared/useApiNotify';
import { useRemote } from '../shared/useRemote';

/** Przesuwa element o jedną pozycję w górę/dół (czysta funkcja — łatwa do testu). */
export const moveItem = <T,>(list: readonly T[], index: number, dir: -1 | 1): T[] => {
  const target = index + dir;
  if (target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

/** Logika strony „Modele AI”: lista, kolejność, włącz/wyłącz, test, usuwanie. */
export const useAiModels = () => {
  const notify = useApiNotify();
  const { data: models, setData: setModels, loading, error, reload: load } = useRemote<AiModel[]>(listAiModels, []);
  const [testing, setTesting] = useState<number | null>(null);
  const [testResults, setTestResults] = useState<Record<number, AiTestResult | { error: string }>>({});
  const [editing, setEditing] = useState<AiModel | 'new' | null>(null);
  const [deleting, setDeleting] = useState<AiModel | null>(null);
  const [busy, setBusy] = useState(false);

  const move = useCallback(async (index: number, dir: -1 | 1) => {
    const next = moveItem(models, index, dir);
    setModels(next); // od razu w UI, potem zapis
    try {
      await reorderAiModels(next.map((m) => m.id));
    } catch (e) {
      notify.error(e);
    }
    load();
  }, [models, setModels, load, notify]);

  const toggle = useCallback(async (m: AiModel) => {
    try {
      await updateAiModel(m.id, { enabled: !m.enabled });
    } catch (e) {
      notify.error(e);
    }
    load();
  }, [load, notify]);

  const test = useCallback(async (m: AiModel) => {
    setTesting(m.id);
    try {
      const env = await testAiModel(m.id);
      if (env.data) setTestResults((r) => ({ ...r, [m.id]: env.data! }));
    } catch (e) {
      setTestResults((r) => ({ ...r, [m.id]: { error: e instanceof Error ? e.message : 'api.server.error' } }));
    } finally {
      setTesting(null);
      load();
    }
  }, [load]);

  const confirmDelete = useCallback(async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      const env = await deleteAiModel(deleting.id);
      notify.success(env.message);
      setDeleting(null);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
      load();
    }
  }, [deleting, load, notify]);

  return {
    models, loading, error, reload: load,
    move, toggle, test, testing, testResults,
    editing, setEditing, deleting, setDeleting, confirmDelete, busy,
  };
};
