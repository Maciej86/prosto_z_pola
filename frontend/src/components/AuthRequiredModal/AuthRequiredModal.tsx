import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { LogIn, UserPlus } from 'lucide-react';
import { forestModalHeaderStyles } from '../forestModalStyles';

/** Wspólny modal dla akcji wymagających logowania (rezerwacja, wiadomość). */
export const AuthRequiredModal = ({ opened, onClose }: { opened: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t('authRequired.title')}
      centered
      radius="lg"
      size="sm"
      styles={forestModalHeaderStyles}
    >
      <Stack gap="lg">
        <Text c="dimmed" fz="sm">
          {t('authRequired.body')}
        </Text>
        <Stack gap="sm">
          <Button
            color="forest.8"
            radius="xl"
            leftSection={<LogIn size={16} />}
            onClick={() => navigate('/logowanie')}
          >
            {t('authRequired.login')}
          </Button>
          <Button
            variant="light"
            color="forest"
            radius="xl"
            leftSection={<UserPlus size={16} />}
            onClick={() => navigate('/rejestracja')}
          >
            {t('authRequired.register')}
          </Button>
        </Stack>
        <Group justify="flex-end">
          <Button variant="subtle" color="gray" radius="xl" onClick={onClose}>
            {t('authRequired.cancel')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
};
