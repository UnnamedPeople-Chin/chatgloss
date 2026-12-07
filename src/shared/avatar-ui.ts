import { getChatKeySiteId, hashText } from './hash';
import { isValidAvatarDataUrl } from './storage';
import type { ChatRule, SiteId } from './types';

const COMMENT_SUFFIX_RE =
  /\s*\((?:Komentar|Comments?|التعليقات|Comentarios|Comentários|评论|コメント|Комментарии)\)\s*$/i;
const NON_LATIN_SCRIPT_START_RE =
  /^[\u0590-\u06FF\u0750-\u077F\u08A0-\u08FF\u0900-\u097F\u0E00-\u0E7F\u1100-\u11FF\u3040-\u30FF\u3130-\u318F\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/;

function stripCommentSuffix(title: string): string {
  return title.replace(COMMENT_SUFFIX_RE, '').trim();
}

export function extractAvatarInitials(title: string): string {
  const base = stripCommentSuffix(title);
  const cleaned = base.replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '#';

  const words = cleaned.split(' ').filter(Boolean);
  const firstWord = words[0] ?? '';
  if (NON_LATIN_SCRIPT_START_RE.test(firstWord)) {
    return Array.from(firstWord)[0] ?? '#';
  }
  if (words.length >= 2) {
    const a = Array.from(words[0]!)[0] ?? '';
    const b = Array.from(words[1]!)[0] ?? '';
    return `${a}${b}`.toUpperCase() || '#';
  }
  return Array.from(firstWord).slice(0, 2).join('').toUpperCase() || '#';
}

export function getAvatarToneIndex(seed: string): number {
  const digest = hashText(seed || 'chatgloss');
  let sum = 0;
  for (let i = 0; i < digest.length; i++) {
    sum = (sum + digest.charCodeAt(i)) % 7;
  }
  return sum;
}

export function resolveRuleAvatar(
  rule: { chatKey: string; title: string; siteId?: SiteId },
  avatarMap: Record<string, string>,
  allRules?: readonly ChatRule[],
): string | null {
  const direct = avatarMap[rule.chatKey];
  if (isValidAvatarDataUrl(direct)) return direct;

  if (rule.chatKey.startsWith('comment:')) {
    const parentKey = rule.chatKey.slice('comment:'.length);
    const parentUrl = avatarMap[parentKey];
    if (isValidAvatarDataUrl(parentUrl)) return parentUrl;
  }

  const isCommentRule = rule.chatKey.startsWith('comment:') || COMMENT_SUFFIX_RE.test(rule.title);
  if (allRules && isCommentRule) {
    const baseTitle = stripCommentSuffix(rule.title).replace(/\s+/g, ' ').toLowerCase();
    const ruleSite = rule.siteId ?? getChatKeySiteId(rule.chatKey);
    if (baseTitle) {
      for (const candidate of allRules) {
        if (!candidate.chatKey || candidate.chatKey.startsWith('comment:')) continue;
        const candSite = candidate.siteId ?? getChatKeySiteId(candidate.chatKey);
        if (candSite !== ruleSite) continue;
        const candTitle = stripCommentSuffix(candidate.title).replace(/\s+/g, ' ').toLowerCase();
        if (candTitle === baseTitle) {
          const url = avatarMap[candidate.chatKey];
          if (isValidAvatarDataUrl(url)) return url;
        }
      }
    }
  }

  return null;
}

export function createAvatarElement(opts: {
  title: string;
  seedKey: string;
  dataUrl?: string | null;
  size?: 'md' | 'sm';
}): HTMLDivElement {
  const sizeClass = opts.size === 'sm' ? 'chat-avatar--sm' : 'chat-avatar--md';
  const wrap = document.createElement('div');
  wrap.className = `chat-avatar ${sizeClass}`;
  wrap.setAttribute('aria-hidden', 'true');

  const mountFallback = () => {
    wrap.textContent = '';
    const span = document.createElement('span');
    span.className = 'chat-avatar-fallback';
    span.setAttribute('data-tone', String(getAvatarToneIndex(opts.seedKey || opts.title)));
    span.textContent = extractAvatarInitials(opts.title);
    wrap.appendChild(span);
  };

  if (isValidAvatarDataUrl(opts.dataUrl)) {
    const img = document.createElement('img');
    img.className = 'chat-avatar-img';
    img.alt = '';
    img.decoding = 'async';
    img.loading = 'lazy';
    img.addEventListener('error', mountFallback, { once: true });
    img.src = opts.dataUrl;
    wrap.appendChild(img);
    return wrap;
  }

  mountFallback();
  return wrap;
}
