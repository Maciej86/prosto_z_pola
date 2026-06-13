import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Group, Stack, Text } from '@mantine/core';
import { ThumbsUp } from 'lucide-react';
import { useAuth } from '../../core/auth/auth';
import { assetUrl, thumbUrlOf } from '../../api/uploads';

/**
 * Nagłówek profilu na górze nawigacji — „czyje to konto".
 * Inicjały + nazwa gospodarstwa + plakietka roli i skrót reputacji.
 * Reputacja (kciuki) na razie placeholder („—") — dane dojdą przy module Opinie.
 */
export const AccountProfileHeader = () => {
  const { t } = useTranslation();
  const { user } = useAuth();

  const farmName = user?.farmName || t('account.profile.noFarmName');
  const initials = (user?.displayName ?? '?').trim().slice(0, 2).toUpperCase();

  return (
    <Group gap="sm" wrap="nowrap">
      <Avatar
        src={user?.avatarUrl ? assetUrl(thumbUrlOf(user.avatarUrl)) : null}
        radius="xl"
        color="forest"
        variant="filled"
        size={40}
      >
        {initials}
      </Avatar>
      <Stack gap={4} style={{ minWidth: 0 }}>
        <Text fw={600} truncate>
          {farmName}
        </Text>
        <Group gap={8} wrap="nowrap">
          <Badge size="xs" color="forest" variant="light">
            {t('account.profile.farmerBadge')}
          </Badge>
          <Group gap={4} wrap="nowrap" c="dimmed">
            <ThumbsUp size={12} />
            <Text fz="xs">—</Text>
          </Group>
        </Group>
      </Stack>
    </Group>
  );
};
