import { Autocomplete, Chip, Group, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import type { UseFormReturnType } from '@mantine/form';
import { useTranslation } from 'react-i18next';
import type { MarketingChannel } from '../../../../types/models';
import { CHANNEL_ICONS, CHANNEL_ORDER } from '../shared/channels';
import { LINK_SUGGESTIONS } from './linkOptions';
import type { PostMetaValues } from './usePostMetaForm';

/** Pola „o czym jest post”: tytuł, fakty, strona docelowa, kampania, termin, kanały. */
export const PostMetaFields = ({ form }: { form: UseFormReturnType<PostMetaValues> }) => {
  const { t } = useTranslation();
  return (
    <Stack gap="sm">
      <TextInput label={t('admin.marketing.post.title')} {...form.getInputProps('title')} />
      <Textarea
        label={t('admin.marketing.post.brief')}
        description={t('admin.marketing.post.briefHint')}
        autosize
        minRows={3}
        maxRows={10}
        {...form.getInputProps('brief')}
      />
      <Group grow align="flex-start">
        <Autocomplete
          label={t('admin.marketing.post.linkPath')}
          description={t('admin.marketing.post.linkPathHint')}
          data={LINK_SUGGESTIONS}
          {...form.getInputProps('linkPath')}
        />
        <TextInput
          label={t('admin.marketing.post.campaign')}
          description={t('admin.marketing.post.campaignHint')}
          placeholder="samozbiory-2027"
          {...form.getInputProps('utmCampaign')}
        />
        <DateInput
          label={t('admin.marketing.post.plannedFor')}
          description={t('admin.marketing.post.plannedForHint')}
          valueFormat="D MMMM YYYY"
          clearable
          value={form.values.plannedFor}
          onChange={(v) => form.setFieldValue('plannedFor', v)}
        />
      </Group>
      <div>
        <Text fz="sm" fw={500} mb={4}>{t('admin.marketing.post.channels')}</Text>
        <Chip.Group multiple value={form.values.channels} onChange={(v) => form.setFieldValue('channels', v as MarketingChannel[])}>
          <Group gap="xs">
            {CHANNEL_ORDER.map((c) => {
              const Icon = CHANNEL_ICONS[c];
              return (
                <Chip key={c} value={c} color="forest" icon={<Icon size={14} />}>
                  {t(`admin.marketing.channels.${c}`)}
                </Chip>
              );
            })}
          </Group>
        </Chip.Group>
        {form.errors.channels && <Text c="red" fz="xs" mt={4}>{form.errors.channels}</Text>}
      </div>
    </Stack>
  );
};
