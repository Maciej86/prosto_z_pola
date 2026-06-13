import { useTranslation } from 'react-i18next';
import { Button, Card, Group, Modal, PasswordInput, Stack, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useDeleteAccount } from './useDeleteAccount';

export const DangerZoneSection = () => {
  const { t } = useTranslation();
  const [opened, modal] = useDisclosure(false);
  const { password, setPassword, busy, confirm } = useDeleteAccount();
  const close = () => { modal.close(); setPassword(''); };

  return (
    <Card withBorder radius="lg" padding="lg" style={{ borderColor: 'var(--mantine-color-red-4)' }}>
      <Title order={3} c="red.7" mb="xs">
        {t('account.settings.danger.title')}
      </Title>
      <Text fz="sm" c="dimmed" mb="md">
        {t('account.settings.danger.lead')}
      </Text>
      <Button color="red" variant="light" radius="xl" onClick={modal.open}>
        {t('account.settings.danger.delete')}
      </Button>

      <Modal
        opened={opened}
        onClose={close}
        title={t('account.settings.danger.confirmTitle')}
        centered
        radius="lg"
        size="sm"
      >
        <Stack gap="md">
          <Text fz="sm" c="dimmed">
            {t('account.settings.danger.confirmBody')}
          </Text>
          <PasswordInput
            label={t('account.settings.danger.passwordLabel')}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
          />
          <Group justify="flex-end">
            <Button variant="default" radius="xl" disabled={busy} onClick={close}>
              {t('account.settings.danger.cancel')}
            </Button>
            <Button color="red" radius="xl" loading={busy} disabled={!password} onClick={confirm}>
              {t('account.settings.danger.confirm')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Card>
  );
};
