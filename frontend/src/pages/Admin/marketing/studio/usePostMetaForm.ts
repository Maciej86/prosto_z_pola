import { useForm } from '@mantine/form';
import { useTranslation } from 'react-i18next';
import type { MarketingChannel, MarketingPost, MarketingPostInput } from '../../../../types/models';

export interface PostMetaValues {
  title: string;
  brief: string;
  linkPath: string;
  utmCampaign: string;
  plannedFor: string | null;
  channels: MarketingChannel[];
}

/** Wartości formularza → ładunek API (puste pola = null). */
export const toPostInput = (v: PostMetaValues): MarketingPostInput => ({
  title: v.title.trim(),
  brief: v.brief.trim(),
  linkPath: v.linkPath.trim() || null,
  utmCampaign: v.utmCampaign.trim().toLowerCase() || null,
  plannedFor: v.plannedFor || null,
  channels: v.channels,
});

/** Wspólny formularz „o czym jest post” — w oknie nowego posta i w edytorze. */
export const usePostMetaForm = (post?: MarketingPost | null) => {
  const { t } = useTranslation();
  return useForm<PostMetaValues>({
    initialValues: {
      title: post?.title ?? '',
      brief: post?.brief ?? '',
      linkPath: post?.linkPath ?? '/kupuj',
      utmCampaign: post?.utmCampaign ?? '',
      plannedFor: post?.plannedFor ?? null,
      channels: post?.variants.map((v) => v.channel) ?? ['facebook_page', 'instagram'],
    },
    validate: {
      title: (v) => (v.trim() ? null : t('admin.marketing.post.errors.title')),
      brief: (v) => (v.trim() ? null : t('admin.marketing.post.errors.brief')),
      linkPath: (v) => (!v.trim() || /^\/[^\s#]*$/.test(v.trim()) ? null : t('admin.marketing.post.errors.linkPath')),
      utmCampaign: (v) => (!v.trim() || /^[a-z0-9._-]+$/i.test(v.trim()) ? null : t('admin.marketing.post.errors.campaign')),
      channels: (v) => (v.length > 0 ? null : t('admin.marketing.post.errors.channels')),
    },
  });
};
