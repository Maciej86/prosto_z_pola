import { useTranslation } from 'react-i18next';
import { ActionIcon, Avatar, Group, Text } from '@mantine/core';
import { Dropzone, IMAGE_MIME_TYPE } from '@mantine/dropzone';
import { Camera, X } from 'lucide-react';
import { assetUrl, thumbUrlOf } from '../../api/uploads';
import { useAvatarUploader } from './useAvatarUploader';

/** Zdjęcie profilowe (jedno). Podgląd kołowy + zmień/usuń. Kontrolowany value/onChange. */
export const AvatarUploader = ({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
}) => {
  const { t } = useTranslation();
  const { busy, handleDrop, handleReject, remove } = useAvatarUploader({ onChange });

  return (
    <Group gap="md" align="center">
      <Avatar src={value ? assetUrl(thumbUrlOf(value)) : null} size={96} radius="50%" />
      <div>
        <Dropzone
          onDrop={(files) => void handleDrop(files)}
          onReject={handleReject}
          accept={IMAGE_MIME_TYPE}
          maxSize={10 * 1024 ** 2}
          loading={busy}
          multiple={false}
          p="sm"
        >
          <Group gap="xs" style={{ pointerEvents: 'none' }}>
            <Camera size={20} />
            <Text fz="sm">{t('account.settings.profile.avatarCta')}</Text>
          </Group>
        </Dropzone>
        {value && (
          <ActionIcon
            variant="subtle"
            color="red"
            mt="xs"
            aria-label={t('account.settings.profile.avatarRemove')}
            onClick={remove}
          >
            <X size={16} />
          </ActionIcon>
        )}
      </div>
    </Group>
  );
};
