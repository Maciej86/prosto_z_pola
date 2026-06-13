import { useEffect, useState } from 'react';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { getAccount, updateProfile } from '../../../api/account';
import { useAuth } from '../../../core/auth/auth';
import { useTk } from '../../../core/i18n/useTk';

interface ProfileValues {
  displayName: string;
  farmName: string;
  bio: string;
  avatarUrl: string | null;
}

export const useAccountSettings = () => {
  const { t, tk } = useTk();
  const { setUser } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const form = useForm<ProfileValues>({
    initialValues: { displayName: '', farmName: '', bio: '', avatarUrl: null },
    validate: {
      displayName: (v) => (v.trim().length < 2 ? t('api.validation.displayName.min') : null),
    },
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await getAccount();
        if (cancelled) return;
        setEmail(data.email);
        form.setValues({
          displayName: data.displayName,
          farmName: data.farmName ?? '',
          bio: data.bio ?? '',
          avatarUrl: data.avatarUrl,
        });
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    if (form.validate().hasErrors) return;
    setSaving(true);
    try {
      const res = await updateProfile({
        displayName: form.values.displayName.trim(),
        farmName: form.values.farmName.trim() || null,
        bio: form.values.bio || null,
        avatarUrl: form.values.avatarUrl,
      });
      if (res.data) setUser(res.data);
      notifications.show({ color: 'green', message: tk(res.message) });
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        e.fields.forEach((f) => form.setFieldError(f.path as keyof ProfileValues, tk(f.message)));
      } else {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      }
    } finally {
      setSaving(false);
    }
  };

  return { form, email, loading, saving, save };
};
