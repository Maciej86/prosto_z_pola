import { useState } from 'react';
import { Button, Group, Modal } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { forestModalHeaderStyles } from '../../../../components/forestModalStyles';
import { createMarketingPost } from '../../../../api/marketing';
import { useApiNotify } from '../shared/useApiNotify';
import { PostMetaFields } from './PostMetaFields';
import { toPostInput, usePostMetaForm } from './usePostMetaForm';

/** Logika okna nowego posta: walidacja, zapis, przejście do edytora. */
const useNewPost = () => {
  const form = usePostMetaForm();
  const navigate = useNavigate();
  const notify = useApiNotify();
  const [saving, setSaving] = useState(false);
  const submit = form.onSubmit(async (v) => {
    setSaving(true);
    try {
      const env = await createMarketingPost(toPostInput(v));
      notify.success(env.message);
      if (env.data) navigate(`/admin/studio/${env.data.id}`);
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  });
  return { form, submit, saving };
};

const Body = () => {
  const { t } = useTranslation();
  const { form, submit, saving } = useNewPost();
  return (
    <form onSubmit={submit}>
      <PostMetaFields form={form} />
      <Group justify="flex-end" mt="md">
        <Button type="submit" color="forest" loading={saving}>{t('admin.marketing.post.create')}</Button>
      </Group>
    </form>
  );
};

export const NewPostModal = ({ opened, onClose }: { opened: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <Modal opened={opened} onClose={onClose} title={t('admin.marketing.post.newTitle')} size="xl" centered styles={forestModalHeaderStyles}>
      {opened && <Body />}
    </Modal>
  );
};
