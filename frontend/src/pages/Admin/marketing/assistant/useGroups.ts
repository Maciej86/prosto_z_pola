import { useCallback, useState } from 'react';
import { createMarketingGroup, deleteMarketingGroup, listMarketingGroups, updateMarketingGroup } from '../../../../api/marketing';
import type { MarketingGroup, MarketingGroupInput } from '../../../../types/models';
import { useApiNotify } from '../shared/useApiNotify';
import { useRemote } from '../shared/useRemote';

/** Lista grup na Facebooku, w których bywamy (bez API — to nasza ewidencja). */
export const useGroups = () => {
  const notify = useApiNotify();
  const { data: groups, loading, reload: load } = useRemote<MarketingGroup[]>(listMarketingGroups, []);
  const [editing, setEditing] = useState<MarketingGroup | 'new' | null>(null);
  const [deleting, setDeleting] = useState<MarketingGroup | null>(null);
  const [busy, setBusy] = useState(false);

  const save = useCallback(async (input: MarketingGroupInput) => {
    setBusy(true);
    try {
      const env = editing && editing !== 'new' ? await updateMarketingGroup(editing.id, input) : await createMarketingGroup(input);
      notify.success(env.message);
      setEditing(null);
      load();
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  }, [editing, load, notify]);

  const confirmDelete = useCallback(async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      notify.success((await deleteMarketingGroup(deleting.id)).message);
      setDeleting(null);
      load();
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  }, [deleting, load, notify]);

  return { groups, loading, editing, setEditing, deleting, setDeleting, save, confirmDelete, busy };
};
