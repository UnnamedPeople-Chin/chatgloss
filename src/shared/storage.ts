import { getBrowserApi, type StorageAreaLike } from './browser-api';
import { normalizeGlossarySource } from './glossary';
import { getChatKeySiteId, hashText, normalizeChatKey } from './hash';
import { normalizeActiveTargetLang, normalizeQuickLangs } from './languages';
import {
  DEFAULT_GLOBAL_SETTINGS,
  DEFAULT_SECRET_SETTINGS,
  type ChatRule,
  type GlobalSettings,
  type GlossaryEntry,
  type PillLayoutMap,
  type SecretSettings,
  type SiteId,
  type SitePillLayout,
  type SourceFilter,
  type TargetLang,
  type UiLocale,
} from './types';

const VALID_UI_LOCALES = new Set<UiLocale>(['auto', 'en', 'id', 'es', 'pt', 'ar', 'zh-CN', 'ja', 'ru']);

export const STORAGE_KEYS = {
  GLOBAL: 'tgtr_global_settings',
  CHAT_RULES: 'tgtr_chat_rules',
  GLOSSARY: 'tgtr_glossary',
  SECRETS: 'tgtr_secrets',
  CACHE_EPOCH: 'tgtr_cache_epoch',
  DISCUSSION_LINKS: 'tgtr_discussion_links',
  PEER_ALIASES: 'tgtr_peer_aliases_v2',
  DISMISSED_OFFERS: 'tgtr_dismissed_offers',
  CHAT_AVATARS: 'tgtr_chat_avatars_v1',
  PILL_LAYOUT: 'tgtr_pill_layout_v1',
} as const;

const AVATAR_DATA_URL_RE = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_URL_LEN = 16_000;
const MAX_AVATAR_CACHE_ENTRIES = 200;

export function isValidAvatarDataUrl(raw: unknown): raw is string {
  return (
    typeof raw === 'string' &&
    raw.length > 0 &&
    raw.length <= MAX_AVATAR_DATA_URL_LEN &&
    AVATAR_DATA_URL_RE.test(raw)
  );
}

export type ChatRuleMap = Record<string, ChatRule>;

/**
 * Extension settings live in browser.storage.sync (fallback storage.local),
 * isolated from web.telegram.org localStorage/IndexedDB so Telegram logout/relog
 * never wipes saved per-channel translation rules.
 */
async function readWithSyncFallback<T>(key: string, fallback: T): Promise<T> {
  const api = getBrowserApi();
  if (api.storageSync) {
    try {
      const synced = await api.storageSync.get(key);
      if (synced[key] !== undefined) {
        return synced[key] as T;
      }
    } catch {
      // Fall through to storage.local
    }
  }
  try {
    const local = await api.storageLocal.get(key);
    if (local[key] !== undefined) {
      return local[key] as T;
    }
  } catch {
    // Use default
  }
  return fallback;
}

async function writeWithSyncMirror(key: string, value: unknown): Promise<void> {
  const api = getBrowserApi();
  // Always mirror to storage.local so offline/non-sync browsers stay consistent.
  await api.storageLocal.set({ [key]: value });
  if (api.storageSync) {
    try {
      await api.storageSync.set({ [key]: value });
    } catch {
      // storage.sync can throw QUOTA_BYTES in extreme cases; local write already succeeded.
    }
  }
}

export async function getGlobalSettings(): Promise<GlobalSettings> {
  const saved = await readWithSyncFallback<Partial<GlobalSettings>>(STORAGE_KEYS.GLOBAL, {});
  const migratedXMode =
    saved.xFeedAutoMode === 'non-latin' && saved.xFeedAutoModeUserSet !== true
      ? 'all-foreign'
      : (saved.xFeedAutoMode ?? DEFAULT_GLOBAL_SETTINGS.xFeedAutoMode);
  const migratedModel =
    saved.byokModel?.trim() === 'gemini-2.5-flash'
      ? 'gemini-3.5-flash-lite'
      : (saved.byokModel ?? DEFAULT_GLOBAL_SETTINGS.byokModel);
  const migratedXEnabled =
    saved.xFeedEnabled === true && saved.xFeedUserSet !== true
      ? false
      : (saved.xFeedEnabled ?? DEFAULT_GLOBAL_SETTINGS.xFeedEnabled);
  const migratedThreadsEnabled =
    saved.threadsFeedEnabled === true && saved.threadsFeedUserSet !== true
      ? false
      : (saved.threadsFeedEnabled ?? DEFAULT_GLOBAL_SETTINGS.threadsFeedEnabled);
  const migratedGithubMode =
    saved.githubFeedAutoMode === 'non-latin' && saved.githubFeedAutoModeUserSet !== true
      ? 'all-foreign'
      : (saved.githubFeedAutoMode ?? DEFAULT_GLOBAL_SETTINGS.githubFeedAutoMode);
  const catchupTargetLang = normalizeActiveTargetLang(
    saved.catchupTargetLang,
    DEFAULT_GLOBAL_SETTINGS.catchupTargetLang,
  );
  const xFeedTargetLang = normalizeActiveTargetLang(
    saved.xFeedTargetLang,
    DEFAULT_GLOBAL_SETTINGS.xFeedTargetLang,
  );
  const threadsFeedTargetLang = normalizeActiveTargetLang(
    saved.threadsFeedTargetLang,
    DEFAULT_GLOBAL_SETTINGS.threadsFeedTargetLang,
  );
  const githubFeedTargetLang = normalizeActiveTargetLang(
    saved.githubFeedTargetLang,
    DEFAULT_GLOBAL_SETTINGS.githubFeedTargetLang,
  );
  const uiLocale: UiLocale =
    typeof saved.uiLocale === 'string' && VALID_UI_LOCALES.has(saved.uiLocale as UiLocale)
      ? (saved.uiLocale as UiLocale)
      : DEFAULT_GLOBAL_SETTINGS.uiLocale;
  const quickLangs = normalizeQuickLangs(saved.quickLangs, DEFAULT_GLOBAL_SETTINGS.quickLangs);
  return {
    ...DEFAULT_GLOBAL_SETTINGS,
    ...saved,
    uiLocale,
    quickLangs,
    xFeedAutoMode: migratedXMode,
    xFeedEnabled: migratedXEnabled,
    xFeedTargetLang,
    threadsFeedEnabled: migratedThreadsEnabled,
    threadsFeedTargetLang,
    githubFeedEnabled: saved.githubFeedEnabled ?? DEFAULT_GLOBAL_SETTINGS.githubFeedEnabled,
    githubFeedTargetLang,
    githubFeedAutoMode: migratedGithubMode,
    catchupTargetLang,
    byokModel: migratedModel,
    enabledSites: {
      ...DEFAULT_GLOBAL_SETTINGS.enabledSites,
      ...(saved.enabledSites ?? {}),
    },
  };
}

export async function saveGlobalSettings(patch: Partial<GlobalSettings>): Promise<GlobalSettings> {
  const current = await getGlobalSettings();
  const xFeedAutoModeUserSet =
    patch.xFeedAutoMode !== undefined && patch.xFeedAutoModeUserSet === undefined
      ? true
      : (patch.xFeedAutoModeUserSet ?? current.xFeedAutoModeUserSet);
  const xFeedUserSet =
    patch.xFeedEnabled !== undefined && patch.xFeedUserSet === undefined
      ? true
      : (patch.xFeedUserSet ?? current.xFeedUserSet);
  const threadsFeedUserSet =
    patch.threadsFeedEnabled !== undefined && patch.threadsFeedUserSet === undefined
      ? true
      : (patch.threadsFeedUserSet ?? current.threadsFeedUserSet);
  const githubFeedAutoModeUserSet =
    patch.githubFeedAutoMode !== undefined && patch.githubFeedAutoModeUserSet === undefined
      ? true
      : (patch.githubFeedAutoModeUserSet ?? current.githubFeedAutoModeUserSet);
  const githubFeedUserSet =
    patch.githubFeedEnabled !== undefined && patch.githubFeedUserSet === undefined
      ? true
      : (patch.githubFeedUserSet ?? current.githubFeedUserSet);
  const normalizedQuick =
    patch.quickLangs !== undefined
      ? normalizeQuickLangs(patch.quickLangs, current.quickLangs)
      : current.quickLangs;
  const next: GlobalSettings = {
    ...current,
    ...patch,
    quickLangs: normalizedQuick,
    ...(xFeedAutoModeUserSet !== undefined ? { xFeedAutoModeUserSet } : {}),
    ...(xFeedUserSet !== undefined ? { xFeedUserSet } : {}),
    ...(threadsFeedUserSet !== undefined ? { threadsFeedUserSet } : {}),
    ...(githubFeedAutoModeUserSet !== undefined ? { githubFeedAutoModeUserSet } : {}),
    ...(githubFeedUserSet !== undefined ? { githubFeedUserSet } : {}),
    enabledSites: {
      ...current.enabledSites,
      ...(patch.enabledSites ?? {}),
    },
  };
  await writeWithSyncMirror(STORAGE_KEYS.GLOBAL, next);
  return next;
}

export async function getSecretSettings(): Promise<SecretSettings> {
  const api = getBrowserApi();
  const raw = await api.storageLocal.get(STORAGE_KEYS.SECRETS);
  const saved = (raw[STORAGE_KEYS.SECRETS] ?? {}) as Partial<SecretSettings>;
  return { ...DEFAULT_SECRET_SETTINGS, ...saved };
}

export async function saveSecretSettings(patch: Partial<SecretSettings>): Promise<SecretSettings> {
  const api = getBrowserApi();
  const current = await getSecretSettings();
  const next: SecretSettings = { ...current, ...patch };
  // Never store API keys in storage.sync.
  await api.storageLocal.set({ [STORAGE_KEYS.SECRETS]: next });
  return next;
}

export async function getChatRulesMap(): Promise<ChatRuleMap> {
  const raw = await readWithSyncFallback<ChatRuleMap>(STORAGE_KEYS.CHAT_RULES, {});
  if (!raw || typeof raw !== 'object') return {};
  const out: ChatRuleMap = {};
  for (const [mapKey, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object') continue;
    const chatKey = entry.chatKey || mapKey;
    const inferredSite = getChatKeySiteId(chatKey);
    const siteId = entry.siteId ?? (inferredSite !== 'telegram' ? inferredSite : undefined);
    out[mapKey] = {
      ...entry,
      chatKey,
      ...(siteId ? { siteId } : {}),
      title: entry.title || chatKey,
    };
  }
  return out;
}

export async function getChatRule(rawChatKey: string | null | undefined): Promise<ChatRule | null> {
  const chatKey = normalizeChatKey(rawChatKey);
  if (!chatKey) return null;
  const map = await getChatRulesMap();
  return map[chatKey] ?? null;
}

export async function setChatRule(
  rawChatKey: string,
  input: {
    siteId?: SiteId;
    title?: string;
    targetLang: TargetLang;
    sourceFilter?: SourceFilter;
  },
): Promise<ChatRule> {
  const chatKey = normalizeChatKey(rawChatKey, input.siteId);
  if (!chatKey) {
    throw new Error(`Invalid chat key: ${rawChatKey}`);
  }
  const map = await getChatRulesMap();
  const existing = map[chatKey];
  const inferredSite = getChatKeySiteId(chatKey);
  const resolvedSiteId =
    input.siteId ?? existing?.siteId ?? (inferredSite !== 'telegram' ? inferredSite : undefined);
  const rule: ChatRule = {
    chatKey,
    ...(resolvedSiteId ? { siteId: resolvedSiteId } : {}),
    title: input.title?.trim() || existing?.title || chatKey,
    targetLang: input.targetLang,
    sourceFilter: input.sourceFilter ?? existing?.sourceFilter,
    updatedAt: Date.now(),
  };
  map[chatKey] = rule;
  await writeWithSyncMirror(STORAGE_KEYS.CHAT_RULES, map);
  return rule;
}

export async function replaceAllChatRules(rules: ChatRule[]): Promise<ChatRuleMap> {
  const next: ChatRuleMap = {};
  for (const r of rules) {
    const key = normalizeChatKey(r.chatKey, r.siteId);
    if (!key) continue;
    const inferredSite = getChatKeySiteId(key);
    const resolvedSite = r.siteId ?? (inferredSite !== 'telegram' ? inferredSite : undefined);
    next[key] = {
      chatKey: key,
      ...(resolvedSite ? { siteId: resolvedSite } : {}),
      title: r.title?.trim() || key,
      targetLang: r.targetLang,
      ...(r.sourceFilter ? { sourceFilter: r.sourceFilter } : {}),
      updatedAt: Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now(),
    };
  }
  await writeWithSyncMirror(STORAGE_KEYS.CHAT_RULES, next);
  return next;
}

export async function mergeChatRules(rules: ChatRule[]): Promise<ChatRuleMap> {
  const map = await getChatRulesMap();
  for (const r of rules) {
    const key = normalizeChatKey(r.chatKey, r.siteId);
    if (!key) continue;
    const inferredSite = getChatKeySiteId(key);
    const resolvedSite = r.siteId ?? map[key]?.siteId ?? (inferredSite !== 'telegram' ? inferredSite : undefined);
    map[key] = {
      chatKey: key,
      ...(resolvedSite ? { siteId: resolvedSite } : {}),
      title: r.title?.trim() || map[key]?.title || key,
      targetLang: r.targetLang,
      ...(r.sourceFilter ? { sourceFilter: r.sourceFilter } : {}),
      updatedAt: Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now(),
    };
  }
  await writeWithSyncMirror(STORAGE_KEYS.CHAT_RULES, map);
  return map;
}

export async function deleteChatRule(rawChatKey: string): Promise<void> {
  const chatKey = normalizeChatKey(rawChatKey);
  if (!chatKey) return;
  const map = await getChatRulesMap();
  if (!(chatKey in map)) return;
  delete map[chatKey];
  await writeWithSyncMirror(STORAGE_KEYS.CHAT_RULES, map);
}

export async function listChatRules(): Promise<ChatRule[]> {
  const map = await getChatRulesMap();
  return Object.values(map).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getCacheEpoch(): Promise<number> {
  const api = getBrowserApi();
  try {
    const raw = await api.storageLocal.get(STORAGE_KEYS.CACHE_EPOCH);
    const val = raw[STORAGE_KEYS.CACHE_EPOCH];
    return typeof val === 'number' ? val : 0;
  } catch {
    return 0;
  }
}

export async function bumpCacheEpoch(): Promise<number> {
  const api = getBrowserApi();
  const next = Date.now();
  await api.storageLocal.set({ [STORAGE_KEYS.CACHE_EPOCH]: next });
  return next;
}

async function readLocalKeyMap(storageKey: string): Promise<Record<string, string>> {
  const api = getBrowserApi();
  try {
    const raw = await api.storageLocal.get(storageKey);
    const val = raw[storageKey];
    if (!val || typeof val !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (typeof v === 'string' && v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

async function saveLocalKeyMapEntry(
  storageKey: string,
  rawKey: string | null | undefined,
  rawValue: string | null | undefined,
  maxEntries: number,
): Promise<void> {
  const key = normalizeChatKey(rawKey);
  const value = normalizeChatKey(rawValue);
  if (!key || !value || key === value) return;

  const api = getBrowserApi();
  try {
    const map = await readLocalKeyMap(storageKey);
    if (map[key] === value) return;
    map[key] = value;

    const keys = Object.keys(map);
    if (keys.length > maxEntries) {
      for (const oldKey of keys.slice(0, keys.length - maxEntries)) {
        delete map[oldKey];
      }
    }
    await api.storageLocal.set({ [storageKey]: map });
  } catch {
    // Non-critical optimization cache; ignore storage errors.
  }
}

export async function getDiscussionLinksMap(): Promise<Record<string, string>> {
  return readLocalKeyMap(STORAGE_KEYS.DISCUSSION_LINKS);
}

export async function saveDiscussionParentLink(
  rawDiscussionKey: string,
  rawParentChannelKey: string,
): Promise<void> {
  return saveLocalKeyMapEntry(STORAGE_KEYS.DISCUSSION_LINKS, rawDiscussionKey, rawParentChannelKey, 100);
}

const LEGACY_PEER_ALIASES_KEY = 'tgtr_peer_aliases';

export async function getPeerAliasesMap(): Promise<Record<string, string>> {
  const api = getBrowserApi();
  void api.storageLocal.remove(LEGACY_PEER_ALIASES_KEY).catch(() => {});

  const rawMap = await readLocalKeyMap(STORAGE_KEYS.PEER_ALIASES);
  const byTargetCount = new Map<string, number>();
  const sanitized: Record<string, string> = {};

  for (const [k, v] of Object.entries(rawMap)) {
    const peerKey = normalizeChatKey(k);
    const targetKey = normalizeChatKey(v);
    if (!peerKey || !targetKey || peerKey === targetKey) continue;
    if (!peerKey.startsWith('peer:') || !targetKey.startsWith('handle:@')) continue;
    sanitized[peerKey] = targetKey;
    byTargetCount.set(targetKey, (byTargetCount.get(targetKey) ?? 0) + 1);
  }

  // Drop ambiguous many-to-one aliases where multiple peers pointed to the same handle.
  for (const [peerKey, targetKey] of Object.entries(sanitized)) {
    if ((byTargetCount.get(targetKey) ?? 0) > 1) {
      delete sanitized[peerKey];
    }
  }

  return sanitized;
}

export async function savePeerAlias(
  rawPeerKey: string,
  rawRuleKey: string,
): Promise<void> {
  const key = normalizeChatKey(rawPeerKey);
  const value = normalizeChatKey(rawRuleKey);
  if (!key || !value || key === value) return;
  if (!key.startsWith('peer:') || !value.startsWith('handle:@')) return;

  const api = getBrowserApi();
  try {
    const map = await readLocalKeyMap(STORAGE_KEYS.PEER_ALIASES);
    let changed = false;

    for (const [existingPeer, existingTarget] of Object.entries(map)) {
      if (existingPeer !== key && existingTarget === value) {
        delete map[existingPeer];
        changed = true;
      }
    }
    if (map[key] !== value) {
      map[key] = value;
      changed = true;
    }
    if (!changed) return;

    const keys = Object.keys(map);
    if (keys.length > 200) {
      for (const oldKey of keys.slice(0, keys.length - 200)) {
        delete map[oldKey];
      }
    }
    await api.storageLocal.set({ [STORAGE_KEYS.PEER_ALIASES]: map });
  } catch {
    // Non-critical optimization cache; ignore storage errors.
  }
}

export async function getGlossaryEntries(): Promise<GlossaryEntry[]> {
  const raw = await readWithSyncFallback<unknown>(STORAGE_KEYS.GLOSSARY, []);
  if (!Array.isArray(raw)) return [];
  const out: GlossaryEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
    const source = typeof obj.source === 'string' ? normalizeGlossarySource(obj.source) : '';
    if (!id || !source) continue;
    const mode = obj.mode === 'protect' ? 'protect' : 'replace';
    const target = typeof obj.target === 'string' ? obj.target.trim() : '';
    if (mode === 'replace' && !target) continue;
    const scopeRaw = typeof obj.scope === 'string' ? obj.scope.trim() : 'global';
    const scope =
      scopeRaw.toLowerCase() === 'global' ? 'global' : (normalizeChatKey(scopeRaw) ?? scopeRaw);
    const targetLang =
      obj.targetLang === 'id' || obj.targetLang === 'en' ? obj.targetLang : 'all';
    const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : true;
    const updatedAt = typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now();
    out.push({ id, source, target, mode, scope, targetLang, enabled, updatedAt });
  }
  return out;
}

export async function saveGlossaryEntries(entries: GlossaryEntry[]): Promise<GlossaryEntry[]> {
  const clean: GlossaryEntry[] = [];
  for (const item of entries) {
    const source = normalizeGlossarySource(item.source);
    if (!source) continue;
    const mode = item.mode === 'protect' ? 'protect' : 'replace';
    const target = item.target.trim();
    if (mode === 'replace' && !target) continue;
    const scopeRaw = item.scope?.trim() || 'global';
    const scope =
      scopeRaw.toLowerCase() === 'global' ? 'global' : (normalizeChatKey(scopeRaw) ?? scopeRaw);
    clean.push({
      id: item.id?.trim() || `gl_${hashText(`${scope}:${source}:${mode}`)}`,
      source,
      target: mode === 'protect' ? target : target,
      mode,
      scope,
      targetLang: item.targetLang === 'id' || item.targetLang === 'en' ? item.targetLang : 'all',
      enabled: item.enabled !== false,
      updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
    });
  }
  await writeWithSyncMirror(STORAGE_KEYS.GLOSSARY, clean);
  await bumpCacheEpoch();
  return clean;
}

export async function upsertGlossaryEntry(
  input: Omit<GlossaryEntry, 'id' | 'updatedAt'> & { id?: string },
): Promise<GlossaryEntry[]> {
  const current = await getGlossaryEntries();
  const id = input.id?.trim() || `gl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const nextEntry: GlossaryEntry = {
    id,
    source: normalizeGlossarySource(input.source),
    target: input.target.trim(),
    mode: input.mode === 'protect' ? 'protect' : 'replace',
    scope:
      input.scope?.trim().toLowerCase() === 'global'
        ? 'global'
        : (normalizeChatKey(input.scope) ?? input.scope?.trim()) || 'global',
    targetLang: input.targetLang === 'id' || input.targetLang === 'en' ? input.targetLang : 'all',
    enabled: input.enabled !== false,
    updatedAt: Date.now(),
  };

  const idx = current.findIndex((e) => e.id === id);
  const next = idx >= 0 ? current.map((e, i) => (i === idx ? nextEntry : e)) : [nextEntry, ...current];
  return saveGlossaryEntries(next);
}

export async function deleteGlossaryEntry(id: string): Promise<GlossaryEntry[]> {
  const current = await getGlossaryEntries();
  const next = current.filter((e) => e.id !== id);
  return saveGlossaryEntries(next);
}

export async function getDismissedAutoOffers(): Promise<Record<string, number>> {
  const api = getBrowserApi();
  try {
    const raw = await api.storageLocal.get(STORAGE_KEYS.DISMISSED_OFFERS);
    const val = raw[STORAGE_KEYS.DISMISSED_OFFERS];
    if (!val || typeof val !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function dismissAutoOffer(rawChatKey: string): Promise<void> {
  const key = normalizeChatKey(rawChatKey) ?? rawChatKey.trim().toLowerCase();
  if (!key) return;
  const api = getBrowserApi();
  try {
    const current = await getDismissedAutoOffers();
    current[key] = Date.now();
    const entries = Object.entries(current).sort((a, b) => a[1] - b[1]);
    if (entries.length > 300) {
      for (const [oldKey] of entries.slice(0, entries.length - 300)) {
        delete current[oldKey];
      }
    }
    await api.storageLocal.set({ [STORAGE_KEYS.DISMISSED_OFFERS]: current });
  } catch {
    // Non-critical UI preference; ignore storage errors.
  }
}

interface StoredAvatarEntry {
  dataUrl: string;
  updatedAt: number;
}

async function readChatAvatarEntries(): Promise<Record<string, StoredAvatarEntry>> {
  const api = getBrowserApi();
  try {
    const raw = await api.storageLocal.get(STORAGE_KEYS.CHAT_AVATARS);
    const val = raw[STORAGE_KEYS.CHAT_AVATARS];
    if (!val || typeof val !== 'object') return {};
    const out: Record<string, StoredAvatarEntry> = {};
    for (const [k, entry] of Object.entries(val as Record<string, unknown>)) {
      const normKey = normalizeChatKey(k);
      if (!normKey || !entry || typeof entry !== 'object') continue;
      const rec = entry as { dataUrl?: unknown; updatedAt?: unknown };
      if (!isValidAvatarDataUrl(rec.dataUrl)) continue;
      const updatedAt =
        typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : Date.now();
      out[normKey] = { dataUrl: rec.dataUrl, updatedAt };
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Local-only cached channel/group avatars stored strictly in storage.local
 * (never written to storage.sync or JSON backups to respect sync quotas).
 */
export async function getChatAvatarsMap(): Promise<Record<string, string>> {
  const entries = await readChatAvatarEntries();
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(entries)) {
    out[k] = v.dataUrl;
  }
  return out;
}

export async function saveChatAvatarsBatch(entries: Record<string, string>): Promise<void> {
  const api = getBrowserApi();
  try {
    const current = await readChatAvatarEntries();
    let changed = false;
    const now = Date.now();

    for (const [rawKey, rawUrl] of Object.entries(entries)) {
      const key = normalizeChatKey(rawKey);
      if (!key || !isValidAvatarDataUrl(rawUrl)) continue;
      const existing = current[key];
      if (existing && existing.dataUrl === rawUrl) continue;
      current[key] = { dataUrl: rawUrl, updatedAt: now };
      changed = true;
    }

    if (!changed) return;

    const sorted = Object.entries(current).sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    if (sorted.length > MAX_AVATAR_CACHE_ENTRIES) {
      for (const [oldKey] of sorted.slice(0, sorted.length - MAX_AVATAR_CACHE_ENTRIES)) {
        delete current[oldKey];
      }
    }

    await api.storageLocal.set({ [STORAGE_KEYS.CHAT_AVATARS]: current });
  } catch {
    // Non-critical visual cache; ignore storage errors.
  }
}

export async function deleteChatAvatar(rawChatKey: string): Promise<void> {
  const key = normalizeChatKey(rawChatKey);
  if (!key) return;
  const api = getBrowserApi();
  try {
    const current = await readChatAvatarEntries();
    if (!(key in current)) return;
    delete current[key];
    await api.storageLocal.set({ [STORAGE_KEYS.CHAT_AVATARS]: current });
  } catch {
    // Non-critical visual cache; ignore storage errors.
  }
}

export function onChatAvatarsChanged(callback: () => void): () => void {
  const api = getBrowserApi();
  return api.onStorageChanged((changes) => {
    if (STORAGE_KEYS.CHAT_AVATARS in changes) {
      callback();
    }
  });
}

const VALID_SITE_IDS = new Set<SiteId>(['telegram', 'x', 'threads', 'discord', 'whatsapp', 'github']);

function clampPillOffset(raw: unknown, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.min(4000, Math.max(12, Math.round(raw)));
}

export function sanitizeSitePillLayout(raw: unknown): SitePillLayout | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const anchorX = rec.anchorX === 'left' || rec.anchorX === 'right' ? rec.anchorX : null;
  const anchorY = rec.anchorY === 'top' || rec.anchorY === 'bottom' ? rec.anchorY : null;
  if (!anchorX || !anchorY) return null;
  if (typeof rec.offsetX !== 'number' || !Number.isFinite(rec.offsetX) || rec.offsetX < 0) {
    return null;
  }
  if (typeof rec.offsetY !== 'number' || !Number.isFinite(rec.offsetY) || rec.offsetY < 0) {
    return null;
  }
  return {
    anchorX,
    anchorY,
    offsetX: clampPillOffset(rec.offsetX, 18),
    offsetY: clampPillOffset(rec.offsetY, 64),
    collapsed: Boolean(rec.collapsed),
    customPosition: Boolean(rec.customPosition),
  };
}

export async function getPillLayoutMap(): Promise<PillLayoutMap> {
  const api = getBrowserApi();
  try {
    const raw = await api.storageLocal.get(STORAGE_KEYS.PILL_LAYOUT);
    const val = raw[STORAGE_KEYS.PILL_LAYOUT];
    if (!val || typeof val !== 'object') return {};
    const out: PillLayoutMap = {};
    for (const [k, entry] of Object.entries(val as Record<string, unknown>)) {
      if (!VALID_SITE_IDS.has(k as SiteId)) continue;
      const sanitized = sanitizeSitePillLayout(entry);
      if (sanitized) out[k as SiteId] = sanitized;
    }
    return out;
  } catch {
    return {};
  }
}

export async function getSitePillLayout(siteId: SiteId): Promise<SitePillLayout | null> {
  const map = await getPillLayoutMap();
  return map[siteId] ?? null;
}

export async function saveSitePillLayout(siteId: SiteId, layout: SitePillLayout): Promise<void> {
  if (!VALID_SITE_IDS.has(siteId)) return;
  const sanitized = sanitizeSitePillLayout(layout);
  if (!sanitized) return;
  const api = getBrowserApi();
  try {
    const map = await getPillLayoutMap();
    map[siteId] = sanitized;
    await api.storageLocal.set({ [STORAGE_KEYS.PILL_LAYOUT]: map });
  } catch {
    // Non-critical UI preference; ignore storage errors.
  }
}

export async function clearSitePillLayout(siteId: SiteId): Promise<void> {
  if (!VALID_SITE_IDS.has(siteId)) return;
  const api = getBrowserApi();
  try {
    const map = await getPillLayoutMap();
    if (!(siteId in map)) return;
    delete map[siteId];
    await api.storageLocal.set({ [STORAGE_KEYS.PILL_LAYOUT]: map });
  } catch {
    // Non-critical UI preference; ignore storage errors.
  }
}

export function onPillLayoutChanged(callback: () => void): () => void {
  const api = getBrowserApi();
  return api.onStorageChanged((changes) => {
    if (STORAGE_KEYS.PILL_LAYOUT in changes) {
      callback();
    }
  });
}

export function onExtensionSettingsChanged(
  callback: (changedKeys: string[]) => void,
): () => void {
  const api = getBrowserApi();
  return api.onStorageChanged((changes) => {
    const keys = Object.keys(changes).filter((k) =>
      k === STORAGE_KEYS.GLOBAL ||
      k === STORAGE_KEYS.CHAT_RULES ||
      k === STORAGE_KEYS.GLOSSARY ||
      k === STORAGE_KEYS.CACHE_EPOCH,
    );
    if (keys.length > 0) {
      callback(keys);
    }
  });
}

export function createInMemoryStorageArea(): StorageAreaLike {
  const data = new Map<string, unknown>();
  return {
    async get(keys) {
      if (keys == null) return Object.fromEntries(data.entries());
      const arr = Array.isArray(keys) ? keys : typeof keys === 'string' ? [keys] : Object.keys(keys);
      const out: Record<string, unknown> = {};
      for (const k of arr) {
        if (data.has(k)) out[k] = data.get(k);
      }
      return out;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) data.set(k, v);
    },
    async remove(keys) {
      const arr = Array.isArray(keys) ? keys : [keys];
      for (const k of arr) data.delete(k);
    },
  };
}
