import { useState } from 'react';
import type { FileRejection } from 'react-dropzone';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../api/client';
import { uploadOfferPhoto } from '../../api/uploads';
import { useTk } from '../../core/i18n/useTk';

const MAX = 3;

export const useOfferPhotosUploader = ({
  value,
  onChange,
  max = MAX,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
}) => {
  const { tk } = useTk();
  const [busy, setBusy] = useState(false);
  const remaining = max - value.length;

  // Pliki wgrywamy RÓWNOLEGLE (Promise.allSettled) — 3 zdjęcia = 1× RTT zamiast 3×.
  // Udane zachowujemy nawet gdy część padnie; o błędzie informujemy jedną notyfikacją.
  const handleDrop = async (files: File[]) => {
    const batch = files.slice(0, max - value.length);
    if (batch.length === 0) return;
    setBusy(true);
    const results = await Promise.allSettled(batch.map((f) => uploadOfferPhoto(f)));
    setBusy(false);

    const uploaded = results
      .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
      .map((r) => r.value);
    if (uploaded.length) onChange([...value, ...uploaded]);

    const firstError = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    if (firstError) {
      const e = firstError.reason;
      notifications.show({
        color: 'red',
        message: tk(e instanceof ApiError ? e.message : 'api.server.error'),
      });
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

  return { busy, remaining, handleDrop, handleReject, setMain, remove, MAX: max };
};
