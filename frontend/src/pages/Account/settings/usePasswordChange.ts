import { useState } from 'react';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { changePassword } from '../../../api/account';
import { useAuth } from '../../../core/auth/auth';
import { useTk } from '../../../core/i18n/useTk';

export const usePasswordChange = () => {
  const { t, tk } = useTk();
  const { setAccessToken } = useAuth();
  const [saving, setSaving] = useState(false);

  const form = useForm({
    initialValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
    validate: {
      currentPassword: (v) => (v.length < 1 ? t('api.validation.password.required') : null),
      newPassword: (v) => (v.length < 8 ? t('api.validation.password.min') : null),
      confirmPassword: (v, values) =>
        v !== values.newPassword ? t('account.settings.password.mismatch') : null,
    },
  });

  const submit = async () => {
    if (form.validate().hasErrors) return;
    setSaving(true);
    try {
      const res = await changePassword(form.values.currentPassword, form.values.newPassword);
      if (res.data?.accessToken) setAccessToken(res.data.accessToken);
      notifications.show({ color: 'green', message: tk(res.message) });
      form.reset();
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        e.fields.forEach((f) =>
          form.setFieldError(f.path as 'currentPassword' | 'newPassword' | 'confirmPassword', tk(f.message)),
        );
      } else {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      }
    } finally {
      setSaving(false);
    }
  };

  return { form, saving, submit };
};
