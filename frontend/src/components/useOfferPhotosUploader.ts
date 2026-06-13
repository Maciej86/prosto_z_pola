import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FileRejection } from 'react-dropzone';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../api/client';
import { uploadOfferPhoto } from '../api/uploads';

const MAX = 3;

export const useOfferPhotosUploader = ({
  value,
  onChange,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
}) => {
  const { t } = useTranslation();
  const tk = (key: string) => t(key as never);
  const [busy, setBusy] = useState(false);
  const remaining = MAX - value.length;

  // POPRAWKA #1: onChange w finally — nie gubimy udanych uploadów,
  // gdy błąd wystąpi w środku pętli (np. 2. plik padnie po wgraniu 1.).
  const handleDrop = async (files: File[]) => {
    setBusy(true);
    const next = [...value];
    try {
      for (const file of files.slice(0, MAX - next.length)) {
        next.push(await uploadOfferPhoto(file));
      }
    } catch (e) {
      notifications.show({
        color: 'red',
        message: tk(e instanceof ApiError ? e.message : 'api.server.error'),
      });
    } finally {
      if (next.length > value.length) onChange(next); // zachowaj to, co się udało
      setBusy(false);
    }
  };

  // POPRAWKA #2: onReject — komunikat zamiast cichej awarii.
  const handleReject = (rejections: FileRejection[]) => {
    const code = rejections[0]?.errors[0]?.code;
    const key = code === 'file-too-large' ? 'api.upload.tooLarge' : 'api.upload.unsupportedType';
    notifications.show({ color: 'orange', message: tk(key) });
  };

  const setMain = (url: string) => onChange([url, ...value.filter((u) => u !== url)]);
  const remove = (url: string) => onChange(value.filter((u) => u !== url));

  return { busy, remaining, handleDrop, handleReject, setMain, remove, MAX };
};
