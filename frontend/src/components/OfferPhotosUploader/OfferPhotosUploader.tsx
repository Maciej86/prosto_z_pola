import { useTranslation } from 'react-i18next';
import { ActionIcon, Box, Group, Image, Loader, Text } from '@mantine/core';
import { Dropzone, IMAGE_MIME_TYPE } from '@mantine/dropzone';
import { Star, Upload, X } from 'lucide-react';
import { assetUrl, thumbUrlOf } from '../../api/uploads';
import { useOfferPhotosUploader } from './useOfferPhotosUploader';

export const OfferPhotosUploader = ({
  value,
  onChange,
  disabled = false,
  max,
  ctaLabel,
  hintText,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  disabled?: boolean;
  max?: number;
  ctaLabel?: string;
  hintText?: string;
}) => {
  const { t } = useTranslation();
  const single = max === 1;
  const { busy, remaining, handleDrop, handleReject, setMain, remove } = useOfferPhotosUploader({
    value,
    onChange,
    max,
  });

  return (
    <div>
      {remaining > 0 && (
        <Dropzone
          onDrop={(files) => void handleDrop(files)}
          onReject={handleReject}
          accept={IMAGE_MIME_TYPE}
          maxSize={10 * 1024 ** 2}
          loading={busy}
          disabled={disabled}
          multiple={remaining > 1}
        >
          <Group justify="center" gap="sm" mih={90} style={{ pointerEvents: 'none' }}>
            <Upload size={28} />
            <div>
              <Text fz="sm" fw={500}>
                {ctaLabel ?? t('offers.form.photos.cta')}
              </Text>
              <Text fz="xs" c="dimmed">
                {hintText ?? t('offers.form.photos.hint', { remaining })}
              </Text>
            </div>
            {busy && <Loader size="sm" />}
          </Group>
        </Dropzone>
      )}

      <Group gap="sm" mt={remaining > 0 && value.length ? 'sm' : 0}>
        {value.map((url, i) => (
          <Box key={url} pos="relative" w={96} h={96}>
            <Image
              src={assetUrl(thumbUrlOf(url))}
              w={96}
              h={96}
              radius="md"
              fit="cover"
              style={{ outline: i === 0 ? '3px solid var(--mantine-color-tomato-6)' : undefined }}
            />
            {!single && (
              <ActionIcon
                size="sm"
                radius="xl"
                variant="filled"
                color={i === 0 ? 'tomato' : 'gray'}
                pos="absolute"
                top={4}
                left={4}
                aria-label={t('offers.form.photos.setMain')}
                onClick={() => setMain(url)}
              >
                <Star size={14} fill={i === 0 ? 'currentColor' : 'none'} />
              </ActionIcon>
            )}
            <ActionIcon
              size="sm"
              radius="xl"
              variant="filled"
              color="dark"
              pos="absolute"
              top={4}
              right={4}
              aria-label={t('offers.form.photos.remove')}
              onClick={() => remove(url)}
            >
              <X size={14} />
            </ActionIcon>
          </Box>
        ))}
      </Group>
    </div>
  );
};
