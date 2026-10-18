import { env } from '../../config/env.js';
import type { MarketingChannel, ReplyGenerateInput } from '../../config/schemas.js';
import { generateText, NoAiModelsError, AllAiModelsFailedError } from '../ai/generate.js';
import { get_marketing_post, save_variant, type MarketingPost } from '../../query/marketing/posts.js';
import { get_marketing_group } from '../../query/marketing/groups.js';
import { buildChannelLink, CHANNEL_SPECS } from './channels.js';
import { checkCompliance, type ComplianceIssue } from './compliance.js';
import { finalizePostText, parseJsonArray, postMessages, replyMessages } from './prompts.js';

export interface VariantWithIssues {
  channel: MarketingChannel;
  body: string;
  aiModelLabel: string | null;
  groupId: number | null;
  publishedAt: string | null;
  publishedUrl: string | null;
  link: string | null;
  issues: ComplianceIssue[];
}

export type PostWithIssues = Omit<MarketingPost, 'variants'> & { variants: VariantWithIssues[] };

/** Link z UTM dla kanału (null, gdy post nie ma strony docelowej). */
const linkFor = (post: MarketingPost, channel: MarketingChannel): string | null => {
  if (!post.linkPath) return null;
  try {
    return buildChannelLink(env.app.url, post.linkPath, channel, post.utmCampaign);
  } catch {
    return null; // ścieżka spoza naszej domeny (np. stary zapis) — bez linku zamiast błędu
  }
};

/** Post z wynikami kontroli zgodności dla każdego wariantu (liczone na bieżąco, nie w bazie). */
export const withIssues = (post: MarketingPost): PostWithIssues => ({
  ...post,
  variants: post.variants.map((v) => ({
    ...v,
    link: linkFor(post, v.channel),
    issues: checkCompliance(v.channel, v.body, env.brandName),
  })),
});

export interface GenerateVariantsResult {
  post: PostWithIssues;
  errors: { channel: MarketingChannel; message: string }[];
}

/**
 * Generuje teksty dla kanałów posta — po kolei (darmowe limity nie lubią równoległych zapytań).
 * Błąd jednego kanału nie przerywa pozostałych; brak modeli przerywa od razu.
 */
export const generateVariants = async (
  postId: number,
  channels?: MarketingChannel[],
): Promise<GenerateVariantsResult | null> => {
  const post = await get_marketing_post(postId);
  if (!post) return null;
  const targets = post.variants.map((v) => v.channel).filter((c) => !channels || channels.includes(c));
  const errors: GenerateVariantsResult['errors'] = [];

  for (const channel of targets) {
    try {
      const result = await generateText({
        purpose: 'post',
        messages: postMessages({
          brand: env.brandName,
          channel,
          title: post.title,
          brief: post.brief,
          hasLink: post.linkPath !== null,
        }),
        maxTokens: channel === 'linkedin' ? 900 : 600,
      });
      // Instagram: link nieklikalny — w treści „link w bio”, sam adres pokazujemy obok w panelu.
      const link = CHANNEL_SPECS[channel].clickableLink ? linkFor(post, channel) : null;
      await save_variant(postId, channel, finalizePostText(result.text, link), {
        aiModelLabel: result.modelLabel,
      });
    } catch (err) {
      if (err instanceof NoAiModelsError) throw err;
      errors.push({
        channel,
        message: err instanceof AllAiModelsFailedError ? err.attempts.map((a) => `${a.label}: ${a.error}`).join('; ') : 'błąd',
      });
    }
  }
  const fresh = await get_marketing_post(postId);
  return fresh ? { post: withIssues(fresh), errors } : null;
};

/** Gdy model nie odda JSON — dzielimy po pustych liniach / numeracji. */
const splitFallback = (text: string): string[] =>
  text
    .split(/\n\s*\n|\n(?=\s*\d+[.)]\s)/)
    .map((s) => s.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter((s) => s.length > 0);

export interface ReplySuggestion {
  text: string;
  issues: ComplianceIssue[];
}

/** 3 propozycje komentarza do posta w grupie (nic nie zapisujemy — treść cudzego posta zostaje u Ciebie). */
export const generateReplies = async (
  input: ReplyGenerateInput,
): Promise<{ suggestions: ReplySuggestion[]; modelLabel: string }> => {
  const group = input.groupId ? await get_marketing_group(input.groupId) : null;
  const result = await generateText({
    purpose: 'reply',
    messages: replyMessages({ brand: env.brandName, goal: input.goal, postText: input.postText, groupName: group?.name }),
    maxTokens: 700,
  });
  const arr = parseJsonArray(result.text);
  const texts = (arr ? arr.filter((x): x is string => typeof x === 'string') : splitFallback(result.text))
    .map((t) => finalizePostText(t, null))
    .filter((t) => t.length > 0)
    .slice(0, 3);
  return {
    // Komentarz to nie post do grupy — ujawnienie sprawdzamy, ale jako kanał grupowy.
    suggestions: texts.map((text) => ({ text, issues: checkCompliance('facebook_group', text, env.brandName) })),
    modelLabel: result.modelLabel,
  };
};
