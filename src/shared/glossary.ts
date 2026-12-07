import { hashText, normalizeChatKey } from './hash';
import type { GlossaryEntry } from './types';

const ARABIC_TATWEEL_RE = /\u0640+/g;

export function normalizeGlossarySource(raw: string): string {
  return raw.replace(ARABIC_TATWEEL_RE, '').replace(/\s+/g, ' ').trim();
}

export function resolveActiveGlossary(
  entries: GlossaryEntry[],
  chatKeys: Array<string | null | undefined>,
  targetLang: string,
): GlossaryEntry[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];

  const normalizedChatKeys = new Set<string>();
  for (const key of chatKeys) {
    if (!key) continue;
    const norm = normalizeChatKey(key) ?? key.trim().toLowerCase();
    if (norm) normalizedChatKeys.add(norm.toLowerCase());
  }

  // Channel-scoped rules override global rules when both define the same source term.
  const selectedBySource = new Map<string, { entry: GlossaryEntry; isScoped: boolean }>();

  for (const entry of entries) {
    if (!entry || entry.enabled !== true) continue;
    const normSource = normalizeGlossarySource(entry.source);
    if (!normSource) continue;

    if (entry.targetLang && entry.targetLang !== 'all' && entry.targetLang !== targetLang) {
      continue;
    }

    const scopeRaw = entry.scope?.trim() || 'global';
    const isGlobal = scopeRaw.toLowerCase() === 'global';
    if (!isGlobal) {
      const normScope = (normalizeChatKey(scopeRaw) ?? scopeRaw).toLowerCase();
      if (!normalizedChatKeys.has(normScope)) {
        continue;
      }
    }

    const dedupeKey = normSource.toLowerCase();
    const existing = selectedBySource.get(dedupeKey);
    const isScoped = !isGlobal;
    if (!existing || (isScoped && !existing.isScoped) || (isScoped === existing.isScoped && entry.updatedAt >= existing.entry.updatedAt)) {
      selectedBySource.set(dedupeKey, { entry, isScoped });
    }
  }

  return Array.from(selectedBySource.values())
    .map((item) => item.entry)
    .sort((a, b) => {
      const aNorm = normalizeGlossarySource(a.source);
      const bNorm = normalizeGlossarySource(b.source);
      if (bNorm.length !== aNorm.length) {
        return bNorm.length - aNorm.length;
      }
      return aNorm.localeCompare(bNorm);
    });
}

export function computeGlossarySignature(entries: GlossaryEntry[]): string {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const canonical = entries
    .map((e) => `${normalizeGlossarySource(e.source).toLowerCase()}|${e.mode}|${e.target.trim()}`)
    .sort()
    .join('\n');
  return canonical ? hashText(canonical) : '';
}
