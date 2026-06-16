import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Group, Stack, Text } from '@mantine/core';
import { ThumbsUp } from 'lucide-react';
import { useAuth } from '../../core/auth/auth';
import { useRole } from '../../core/auth/useRole';
import { assetUrl, thumbUrlOf } from '../../api/uploads';
import { useAccountStats } from './AccountStatsContext';

/**
 * Nagłówek profilu na górze nawigacji — „czyje to konto".
 * Inicjały + nazwa + plakietka roli i skrót reputacji.
 * - rolnik: nazwa gospodarstwa + plakietka „Rolnik" + reputacja (kciuki, realne dane),
 * - klient: nick + plakietka „Klient" (bez reputacji — klienta się nie ocenia).
 */
export const AccountProfileHeader = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { isFarmer } = useRole();
  const stats = useAccountStats();

  // Rolnik prezentuje się gospodarstwem, klient — swoim nickiem.
  const primaryName = isFarmer
    ? user?.farmName || t('account.profile.noFarmName')
    : user?.displayName || t('account.profile.noDisplayName');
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
          {primaryName}
        </Text>
        <Group gap={8} wrap="nowrap">
          <Badge size="xs" color={isFarmer ? 'forest' : 'tomato'} variant="light">
            {t(isFarmer ? 'account.profile.farmerBadge' : 'account.profile.customerBadge')}
          </Badge>
          {/* Reputacja dotyczy tylko rolnika — klienta się nie ocenia. */}
          {isFarmer && (
            <Group gap={4} wrap="nowrap" c="dimmed">
              <ThumbsUp size={12} />
              <Text fz="xs">{stats.reviewsUp}</Text>
            </Group>
          )}
        </Group>
      </Stack>
    </Group>
  );
};
