import { useTranslation } from 'react-i18next';
import { Button, Card, Center, Loader, Stack, Text, TextInput, Title } from '@mantine/core';
import { AvatarUploader } from '../../../components/AvatarUploader';
import { OfferDescriptionEditor } from '../../../components/OfferDescriptionEditor';
import { useAccountSettings } from './useAccountSettings';

export const ProfileSection = () => {
  const { t } = useTranslation();
  const { form, email, loading, saving, save } = useAccountSettings();

  if (loading) {
    return (
      <Card withBorder radius="lg" padding="lg">
        <Center py="xl"><Loader color="forest.6" /></Center>
      </Card>
    );
  }

  return (
    <Card withBorder radius="lg" padding="lg">
      <Title order={3} c="forest.9" mb="md">
        {t('account.settings.profile.title')}
      </Title>
      <Stack gap="md">
        <AvatarUploader
          value={form.values.avatarUrl}
          onChange={(url) => form.setFieldValue('avatarUrl', url)}
        />
        <TextInput label={t('account.settings.profile.email')} value={email} disabled />
        <TextInput
          label={t('account.settings.profile.displayName')}
          {...form.getInputProps('displayName')}
        />
        <TextInput
          label={t('account.settings.profile.farmName')}
          {...form.getInputProps('farmName')}
        />
        <div>
          <Text fz="sm" fw={500} mb={4}>
            {t('account.settings.profile.bio')}
          </Text>
          <OfferDescriptionEditor
            value={form.values.bio}
            onChange={(html) => form.setFieldValue('bio', html)}
          />
        </div>
        <Button
          color="forest.8"
          radius="xl"
          loading={saving}
          onClick={save}
          style={{ alignSelf: 'flex-start' }}
        >
          {t('account.settings.profile.save')}
        </Button>
      </Stack>
    </Card>
  );
};
