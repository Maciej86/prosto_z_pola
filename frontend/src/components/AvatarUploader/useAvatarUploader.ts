import { useState } from 'react';
import type { FileRejection } from 'react-dropzone';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../api/client';
import { uploadAvatar } from '../../api/uploads';
import { useTk } from '../../core/i18n/useTk';

export const useAvatarUploader = ({
  onChange,
}: {
  onChange: (url: string | null) => void;
}) => {
  const { tk } = useTk();
  const [busy, setBusy] = useState(false);

  const handleDrop = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadAvatar(file));
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setBusy(false);
    }
  };

  const handleReject = (rejections: FileRejection[]) => {
    const code = rejections[0]?.errors[0]?.code;
    const key = code === 'file-too-large' ? 'api.upload.tooLarge' : 'api.upload.unsupportedType';
    notifications.show({ color: 'orange', message: tk(key) });
  };

  const remove = () => onChange(null);

  return { busy, handleDrop, handleReject, remove };
};
