import { useTranslation } from 'react-i18next';
import { Button, Card, PasswordInput, Stack, Title } from '@mantine/core';
import { usePasswordChange } from './usePasswordChange';

export const PasswordSection = () => {
  const { t } = useTranslation();
  const { form, saving, submit } = usePasswordChange();

  return (
    <Card withBorder radius="lg" padding="lg">
      <Title order={3} c="forest.9" mb="md">
        {t('account.settings.password.title')}
      </Title>
      <Stack gap="md">
        <PasswordInput
          label={t('account.settings.password.current')}
          autoComplete="current-password"
          {...form.getInputProps('currentPassword')}
        />
        <PasswordInput
          label={t('account.settings.password.new')}
          autoComplete="new-password"
          {...form.getInputProps('newPassword')}
        />
        <PasswordInput
          label={t('account.settings.password.confirm')}
          autoComplete="new-password"
          {...form.getInputProps('confirmPassword')}
        />
        <Button
          color="forest.8"
          radius="xl"
          loading={saving}
          onClick={submit}
          style={{ alignSelf: 'flex-start' }}
        >
          {t('account.settings.password.save')}
        </Button>
      </Stack>
    </Card>
  );
};
