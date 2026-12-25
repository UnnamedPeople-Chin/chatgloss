import type { SiteId } from './types';

/**
 * Fast deterministic dual-lane 64-bit string hash (base36) for cache keys and
 * edited-message change detection. Not for cryptography.
 */
export function hashText(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

const MULTI_SITE_KEY_RE = /^(x|threads|discord|whatsapp|github):[a-z0-9_@.:/-]{1,128}$/i;

export function getChatKeySiteId(chatKey: string | null | undefined): SiteId {
  if (!chatKey) return 'telegram';
  const lower = chatKey.trim().toLowerCase();
  if (lower.startsWith('x:')) return 'x';
  if (lower.startsWith('threads:')) return 'threads';
  if (lower.startsWith('discord:')) return 'discord';
  if (lower.startsWith('whatsapp:')) return 'whatsapp';
  if (lower.startsWith('github:')) return 'github';
  return 'telegram';
}

/**
 * Normalizes a Telegram Web A / Web K URL hash or peer identifier (or namespaced
 * multi-site chat identifier) into a stable canonical chatKey that survives reloads,
 * topic switches, and relogs.
 *
 * Examples:
 * - "#-1001234567890" -> "peer:-1001234567890"
 * - "#-1001234567890_55" (forum topic) -> "peer:-1001234567890"
 * - "#123456789" -> "peer:123456789"
 * - "#@MediaOffside?thread=1" -> "handle:@mediaoffside"
 * - "#/im?p=@MediaOffside" -> "handle:@mediaoffside"
 * - "discord:guild/123" -> "discord:guild/123"
 */
export function normalizeChatKey(raw: string | null | undefined, siteId?: SiteId): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value) return null;

  if (MULTI_SITE_KEY_RE.test(value)) {
    return value.toLowerCase();
  }

  if (siteId && siteId !== 'telegram') {
    let cleaned = value.replace(/^[#/]+/, '');
    const queryIdx = cleaned.indexOf('?');
    if (queryIdx !== -1) {
      cleaned = cleaned.slice(0, queryIdx);
    }
    cleaned = cleaned
      .replace(/^\/+|\/+$/g, '')
      .replace(/[^a-zA-Z0-9_@.:/-]/g, '')
      .slice(0, 128)
      .toLowerCase();
    return cleaned ? `${siteId}:${cleaned}` : null;
  }

  if (value.toLowerCase().startsWith('comment:')) {
    const inner = normalizeChatKey(value.slice('comment:'.length));
    return inner ? `comment:${inner}` : null;
  }

  if (value.startsWith('#')) {
    value = value.slice(1);
  }
  value = value.replace(/^\/+/, '');
  if (!value) return null;

  // Handle legacy "?p=..." query parameter if present.
  const queryIdx = value.indexOf('?');
  if (queryIdx !== -1) {
    const query = value.slice(queryIdx + 1);
    const params = new URLSearchParams(query);
    const peerParam = params.get('p');
    if (peerParam) {
      value = peerParam;
    } else {
      value = value.slice(0, queryIdx);
    }
  }

  value = value.trim();
  if (!value) return null;

  // Numeric peer / channel / group / user ID (optionally with _topicId suffix).
  const numericMatch = value.match(/^(-?\d+)(?:_\d+)?$/);
  if (numericMatch && numericMatch[1]) {
    return `peer:${numericMatch[1]}`;
  }

  // Handle @username.
  const handleMatch = value.match(/^@?([a-zA-Z0-9_]{3,64})$/);
  if (handleMatch && handleMatch[1]) {
    // Exclude non-chat Telegram hash routes like "im", "settings", "archived".
    const lower = handleMatch[1].toLowerCase();
    if (['im', 'settings', 'archived', 'contacts', 'calls'].includes(lower)) {
      return null;
    }
    return `handle:@${lower}`;
  }

  // Fallback for pre-prefixed keys already normalized.
  if (value.startsWith('peer:') || value.startsWith('handle:@')) {
    return value.toLowerCase();
  }

  return null;
}
