import { normalizeGlossarySource } from './glossary';
import { getChatKeySiteId, normalizeChatKey } from './hash';
import {
  isActiveTargetLang,
  normalizeActiveTargetLang,
  normalizeQuickLangs,
  normalizeTargetLang,
} from './languages';
import type {
  AiAssistProviderId,
  ChatRule,
  DisplayMode,
  GlobalSettings,
  GlossaryEntry,
  ProviderId,
  SiteId,
  SourceFilter,
  UiLocale,
  XFeedAutoMode,
} from './types';

export interface TeleGlossBackupV1 {
  schemaVersion: 1;
  app: 'telegloss' | 'chatgloss';
  exportedAt: string;
  globalSettings: Partial<GlobalSettings>;
  chatRules: ChatRule[];
  glossary: GlossaryEntry[];
}

export type BackupParseResult =
  | {
      ok: true;
      data: TeleGlossBackupV1;
      summary: {
        rulesCount: number;
        glossaryCount: number;
        skippedInvalid: number;
      };
    }
  | {
      ok: false;
      error: string;
    };

const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
const VALID_SITE_IDS = new Set<SiteId>(['telegram', 'x', 'threads', 'discord', 'whatsapp', 'github']);
const VALID_UI_LOCALES = new Set<UiLocale>(['auto', 'en', 'id', 'es', 'pt', 'ar', 'zh-CN', 'ja', 'ru']);
const VALID_SOURCE_FILTERS = new Set<SourceFilter>(['auto', 'non-latin', 'ar']);
const VALID_DISPLAY_MODES = new Set<DisplayMode>(['replace', 'bilingual']);
const VALID_PROVIDERS = new Set<ProviderId>(['google-free', 'gemini', 'openai-compat', 'deepl']);
const VALID_AI_ASSIST_PROVIDERS = new Set<AiAssistProviderId>(['gemini', 'openai-compat']);
const VALID_X_AUTO_MODES = new Set<XFeedAutoMode>(['non-latin', 'all-foreign', 'manual']);
const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'apiKey', 'secrets']);

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function sanitizeJsonObject<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonObject(item)) as unknown as T;
  }
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(k)) continue;
    out[k] = sanitizeJsonObject(v);
  }
  return out as T;
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildBackupPayload(
  settings: GlobalSettings,
  rules: ChatRule[],
  glossary: GlossaryEntry[],
): TeleGlossBackupV1 {
  const safeGlobal: Partial<GlobalSettings> = {
    enabled: Boolean(settings.enabled),
    autoTranslateComments: Boolean(settings.autoTranslateComments),
    autoOfferForeignChat: Boolean(settings.autoOfferForeignChat),
    defaultSourceFilter: settings.defaultSourceFilter,
    displayMode: settings.displayMode,
    showFloatingPill: Boolean(settings.showFloatingPill),
    hoverDelayMs: Math.min(600, Math.max(100, Number(settings.hoverDelayMs) || 250)),
    antiIndoBakuGuard: Boolean(settings.antiIndoBakuGuard),
    provider: settings.provider,
    aiAssistProvider: settings.aiAssistProvider,
    byokModel: String(settings.byokModel ?? '').trim(),
    byokBaseUrl: String(settings.byokBaseUrl ?? '').trim(),
    deeplUsePro: Boolean(settings.deeplUsePro),
    enabledSites: {
      telegram: settings.enabledSites?.telegram !== false,
      x: settings.enabledSites?.x !== false,
      threads: settings.enabledSites?.threads !== false,
      discord: settings.enabledSites?.discord !== false,
      whatsapp: settings.enabledSites?.whatsapp !== false,
      github: settings.enabledSites?.github !== false,
    },
    xFeedEnabled: Boolean(settings.xFeedEnabled),
    xFeedTargetLang: normalizeActiveTargetLang(settings.xFeedTargetLang, 'en'),
    xFeedAutoMode: settings.xFeedAutoMode ?? 'all-foreign',
    threadsFeedEnabled: Boolean(settings.threadsFeedEnabled),
    threadsFeedTargetLang: normalizeActiveTargetLang(settings.threadsFeedTargetLang, 'en'),
    threadsFeedAutoMode: settings.threadsFeedAutoMode ?? 'all-foreign',
    githubFeedEnabled: Boolean(settings.githubFeedEnabled),
    githubFeedTargetLang: normalizeActiveTargetLang(settings.githubFeedTargetLang, 'en'),
    githubFeedAutoMode: settings.githubFeedAutoMode ?? 'all-foreign',
    catchupTargetLang: normalizeActiveTargetLang(settings.catchupTargetLang, 'en'),
    uiLocale: settings.uiLocale ?? 'en',
    quickLangs: normalizeQuickLangs(settings.quickLangs, ['en', 'id']),
  };

  const safeRules: ChatRule[] = rules.map((r) => ({
    chatKey: r.chatKey,
    ...(r.siteId ? { siteId: r.siteId } : {}),
    title: r.title,
    targetLang: r.targetLang,
    ...(r.sourceFilter ? { sourceFilter: r.sourceFilter } : {}),
    updatedAt: r.updatedAt,
  }));

  const safeGlossary: GlossaryEntry[] = glossary.map((g) => ({
    id: g.id,
    source: g.source,
    target: g.target,
    mode: g.mode,
    scope: g.scope,
    ...(g.targetLang ? { targetLang: g.targetLang } : {}),
    enabled: g.enabled,
    updatedAt: g.updatedAt,
  }));

  return {
    schemaVersion: 1,
    app: 'chatgloss',
    exportedAt: new Date().toISOString(),
    globalSettings: safeGlobal,
    chatRules: safeRules,
    glossary: safeGlossary,
  };
}

export function parseAndValidateBackup(rawJson: string): BackupParseResult {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return { ok: false, error: 'File JSON kosong.' };
  }

  const byteLen =
    typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(rawJson).byteLength : rawJson.length;
  if (byteLen > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Ukuran file backup melebihi batas 2 MB.' };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Format JSON tidak valid.' };
  }

  if (!isPlainRecord(parsedRaw)) {
    return { ok: false, error: 'Struktur root backup harus berupa objek JSON.' };
  }

  const parsed = sanitizeJsonObject(parsedRaw);
  if (parsed.schemaVersion !== 1) {
    return { ok: false, error: 'Versi skema backup tidak didukung (harus schemaVersion: 1).' };
  }

  if (parsed.app !== undefined && parsed.app !== 'telegloss' && parsed.app !== 'chatgloss') {
    return { ok: false, error: 'This JSON file is not a valid ChatGloss backup.' };
  }

  const safeGlobal: Partial<GlobalSettings> = {};
  if (isPlainRecord(parsed.globalSettings)) {
    const gs = parsed.globalSettings;
    if (typeof gs.enabled === 'boolean') safeGlobal.enabled = gs.enabled;
    if (typeof gs.autoTranslateComments === 'boolean') safeGlobal.autoTranslateComments = gs.autoTranslateComments;
    if (typeof gs.autoOfferForeignChat === 'boolean') safeGlobal.autoOfferForeignChat = gs.autoOfferForeignChat;
    if (typeof gs.showFloatingPill === 'boolean') safeGlobal.showFloatingPill = gs.showFloatingPill;
    if (typeof gs.antiIndoBakuGuard === 'boolean') safeGlobal.antiIndoBakuGuard = gs.antiIndoBakuGuard;
    if (typeof gs.deeplUsePro === 'boolean') safeGlobal.deeplUsePro = gs.deeplUsePro;
    if (typeof gs.defaultSourceFilter === 'string' && VALID_SOURCE_FILTERS.has(gs.defaultSourceFilter as SourceFilter)) {
      safeGlobal.defaultSourceFilter = gs.defaultSourceFilter as SourceFilter;
    }
    if (typeof gs.displayMode === 'string' && VALID_DISPLAY_MODES.has(gs.displayMode as DisplayMode)) {
      safeGlobal.displayMode = gs.displayMode as DisplayMode;
    }
    if (typeof gs.provider === 'string' && VALID_PROVIDERS.has(gs.provider as ProviderId)) {
      safeGlobal.provider = gs.provider as ProviderId;
    }
    if (typeof gs.aiAssistProvider === 'string' && VALID_AI_ASSIST_PROVIDERS.has(gs.aiAssistProvider as AiAssistProviderId)) {
      safeGlobal.aiAssistProvider = gs.aiAssistProvider as AiAssistProviderId;
    }
    if (isPlainRecord(gs.enabledSites)) {
      const es = gs.enabledSites;
      safeGlobal.enabledSites = {
        telegram: typeof es.telegram === 'boolean' ? es.telegram : true,
        x: typeof es.x === 'boolean' ? es.x : true,
        threads: typeof es.threads === 'boolean' ? es.threads : true,
        discord: typeof es.discord === 'boolean' ? es.discord : true,
        whatsapp: typeof es.whatsapp === 'boolean' ? es.whatsapp : true,
        github: typeof es.github === 'boolean' ? es.github : true,
      };
    }
    if (typeof gs.xFeedEnabled === 'boolean') {
      safeGlobal.xFeedEnabled = gs.xFeedEnabled;
      safeGlobal.xFeedUserSet = true;
    }
    if (typeof gs.xFeedTargetLang === 'string' && isActiveTargetLang(gs.xFeedTargetLang)) {
      safeGlobal.xFeedTargetLang = normalizeActiveTargetLang(gs.xFeedTargetLang, 'en');
    }
    if (typeof gs.xFeedAutoMode === 'string' && VALID_X_AUTO_MODES.has(gs.xFeedAutoMode as XFeedAutoMode)) {
      safeGlobal.xFeedAutoMode = gs.xFeedAutoMode as XFeedAutoMode;
      safeGlobal.xFeedAutoModeUserSet = true;
    }
    if (typeof gs.threadsFeedEnabled === 'boolean') {
      safeGlobal.threadsFeedEnabled = gs.threadsFeedEnabled;
      safeGlobal.threadsFeedUserSet = true;
    }
    if (typeof gs.threadsFeedTargetLang === 'string' && isActiveTargetLang(gs.threadsFeedTargetLang)) {
      safeGlobal.threadsFeedTargetLang = normalizeActiveTargetLang(gs.threadsFeedTargetLang, 'en');
    }
    if (typeof gs.threadsFeedAutoMode === 'string' && VALID_X_AUTO_MODES.has(gs.threadsFeedAutoMode as XFeedAutoMode)) {
      safeGlobal.threadsFeedAutoMode = gs.threadsFeedAutoMode as XFeedAutoMode;
    }
    if (typeof gs.githubFeedEnabled === 'boolean') {
      safeGlobal.githubFeedEnabled = gs.githubFeedEnabled;
      safeGlobal.githubFeedUserSet = true;
    }
    if (typeof gs.githubFeedTargetLang === 'string' && isActiveTargetLang(gs.githubFeedTargetLang)) {
      safeGlobal.githubFeedTargetLang = normalizeActiveTargetLang(gs.githubFeedTargetLang, 'en');
    }
    if (typeof gs.githubFeedAutoMode === 'string' && VALID_X_AUTO_MODES.has(gs.githubFeedAutoMode as XFeedAutoMode)) {
      safeGlobal.githubFeedAutoMode = gs.githubFeedAutoMode as XFeedAutoMode;
      safeGlobal.githubFeedAutoModeUserSet = true;
    }
    if (typeof gs.catchupTargetLang === 'string' && isActiveTargetLang(gs.catchupTargetLang)) {
      safeGlobal.catchupTargetLang = normalizeActiveTargetLang(gs.catchupTargetLang, 'en');
    }
    if (typeof gs.uiLocale === 'string' && VALID_UI_LOCALES.has(gs.uiLocale as UiLocale)) {
      safeGlobal.uiLocale = gs.uiLocale as UiLocale;
    }
    if (Array.isArray(gs.quickLangs)) {
      safeGlobal.quickLangs = normalizeQuickLangs(gs.quickLangs, ['en', 'id']);
    }
    if (typeof gs.hoverDelayMs === 'number' && Number.isFinite(gs.hoverDelayMs)) {
      safeGlobal.hoverDelayMs = Math.round(Math.min(600, Math.max(100, gs.hoverDelayMs)));
    }
    if (typeof gs.byokModel === 'string' && gs.byokModel.trim() && gs.byokModel.trim().length <= 120) {
      safeGlobal.byokModel = gs.byokModel.trim();
    }
    if (typeof gs.byokBaseUrl === 'string' && gs.byokBaseUrl.trim() && isValidHttpUrl(gs.byokBaseUrl.trim())) {
      safeGlobal.byokBaseUrl = gs.byokBaseUrl.trim();
    }
  }

  let skippedInvalid = 0;
  const rulesByKey = new Map<string, ChatRule>();

  if (Array.isArray(parsed.chatRules)) {
    for (const item of parsed.chatRules) {
      if (!isPlainRecord(item)) {
        skippedInvalid++;
        continue;
      }
      const rawSiteId =
        typeof item.siteId === 'string' && VALID_SITE_IDS.has(item.siteId as SiteId)
          ? (item.siteId as SiteId)
          : undefined;
      const rawKey = typeof item.chatKey === 'string' ? item.chatKey : '';
      const normKey = normalizeChatKey(rawKey, rawSiteId);
      const targetLang =
        typeof item.targetLang === 'string' ? normalizeTargetLang(item.targetLang) : null;

      if (!normKey || !targetLang) {
        skippedInvalid++;
        continue;
      }

      const sourceFilter =
        typeof item.sourceFilter === 'string' && VALID_SOURCE_FILTERS.has(item.sourceFilter as SourceFilter)
          ? (item.sourceFilter as SourceFilter)
          : undefined;
      const rawTitle = typeof item.title === 'string' ? item.title.trim().slice(0, 160) : '';
      const inferredSite = getChatKeySiteId(normKey);
      const siteId = rawSiteId ?? (inferredSite !== 'telegram' ? inferredSite : undefined);
      const updatedAt =
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now();

      rulesByKey.set(normKey, {
        chatKey: normKey,
        ...(siteId ? { siteId } : {}),
        title: rawTitle || normKey,
        targetLang,
        ...(sourceFilter ? { sourceFilter } : {}),
        updatedAt,
      });
    }
  }

  const glossaryOut: GlossaryEntry[] = [];
  const seenGlossaryIds = new Set<string>();

  if (Array.isArray(parsed.glossary)) {
    for (let i = 0; i < parsed.glossary.length; i++) {
      const item = parsed.glossary[i];
      if (!isPlainRecord(item)) {
        skippedInvalid++;
        continue;
      }
      const source = typeof item.source === 'string' ? normalizeGlossarySource(item.source) : '';
      if (!source || source.length > 120) {
        skippedInvalid++;
        continue;
      }

      const mode = item.mode === 'protect' ? 'protect' : item.mode === 'replace' ? 'replace' : null;
      if (!mode) {
        skippedInvalid++;
        continue;
      }

      const target = typeof item.target === 'string' ? item.target.trim() : '';
      if (target.length > 120 || (mode === 'replace' && !target)) {
        skippedInvalid++;
        continue;
      }

      const rawScope = typeof item.scope === 'string' ? item.scope.trim() : 'global';
      let scope = 'global';
      if (rawScope && rawScope.toLowerCase() !== 'global') {
        const normScope = normalizeChatKey(rawScope);
        if (!normScope) {
          skippedInvalid++;
          continue;
        }
        scope = normScope;
      }

      const targetLang =
        typeof item.targetLang === 'string' && isActiveTargetLang(item.targetLang)
          ? normalizeActiveTargetLang(item.targetLang, 'en')
          : 'all';
      const enabled = typeof item.enabled === 'boolean' ? item.enabled : true;
      const updatedAt =
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now();

      let id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `gl_imp_${i}`;
      if (seenGlossaryIds.has(id)) {
        id = `${id}_${i}`;
      }
      seenGlossaryIds.add(id);

      glossaryOut.push({
        id,
        source,
        target: mode === 'protect' ? '' : target,
        mode,
        scope,
        targetLang,
        enabled,
        updatedAt,
      });
    }
  }

  const chatRules = Array.from(rulesByKey.values());
  return {
    ok: true,
    data: {
      schemaVersion: 1,
      app: parsed.app === 'chatgloss' ? 'chatgloss' : 'telegloss',
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      globalSettings: safeGlobal,
      chatRules,
      glossary: glossaryOut,
    },
    summary: {
      rulesCount: chatRules.length,
      glossaryCount: glossaryOut.length,
      skippedInvalid,
    },
  };
}
