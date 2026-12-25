import type { ActiveTargetLang, TargetLang } from './languages';

export type { ActiveTargetLang, TargetLang } from './languages';
export type SiteId = 'telegram' | 'x' | 'threads' | 'discord' | 'whatsapp' | 'github';
export type PillAnchorX = 'left' | 'right';
export type PillAnchorY = 'top' | 'bottom';

export interface SitePillLayout {
  anchorX: PillAnchorX;
  anchorY: PillAnchorY;
  offsetX: number;
  offsetY: number;
  collapsed?: boolean;
  customPosition?: boolean;
}

export type PillLayoutMap = Partial<Record<SiteId, SitePillLayout>>;
export type ResolvedUiLocale = 'en' | 'id' | 'es' | 'pt' | 'ar' | 'zh-CN' | 'ja' | 'ru';
export type UiLocale = 'auto' | ResolvedUiLocale;
export type TranslationTargetCode = ActiveTargetLang | (string & {});
export type SourceFilter = 'auto' | 'non-latin' | 'ar';
export type DisplayMode = 'replace' | 'bilingual';
export type ProviderId = 'google-free' | 'gemini' | 'openai-compat' | 'deepl';
export type AiAssistProviderId = 'gemini' | 'openai-compat';
export type AiAssistMode = 'retranslate' | 'explain' | 'catchup';
export type XFeedAutoMode = 'non-latin' | 'all-foreign' | 'manual';

export interface EnabledSites {
  telegram: boolean;
  x: boolean;
  threads: boolean;
  discord: boolean;
  whatsapp: boolean;
  github: boolean;
}

export interface GlossaryEntry {
  id: string;
  source: string;
  target: string;
  mode: 'replace' | 'protect';
  scope: 'global' | string;
  targetLang?: 'all' | ActiveTargetLang;
  enabled: boolean;
  updatedAt: number;
}

export interface ChatRule {
  chatKey: string;
  siteId?: SiteId;
  title: string;
  targetLang: TargetLang;
  sourceFilter?: SourceFilter;
  updatedAt: number;
}

export interface GlobalSettings {
  enabled: boolean;
  uiLocale: UiLocale;
  quickLangs: [ActiveTargetLang, ActiveTargetLang];
  autoTranslateComments: boolean;
  autoOfferForeignChat: boolean;
  defaultSourceFilter: SourceFilter;
  displayMode: DisplayMode;
  showFloatingPill: boolean;
  hoverDelayMs: number;
  antiIndoBakuGuard: boolean;
  provider: ProviderId;
  aiAssistProvider: AiAssistProviderId;
  byokModel: string;
  byokBaseUrl: string;
  deeplUsePro: boolean;
  enabledSites: EnabledSites;
  xFeedEnabled: boolean;
  xFeedTargetLang: ActiveTargetLang;
  xFeedAutoMode: XFeedAutoMode;
  xFeedAutoModeUserSet?: boolean;
  xFeedUserSet?: boolean;
  threadsFeedEnabled: boolean;
  threadsFeedTargetLang: ActiveTargetLang;
  threadsFeedAutoMode: XFeedAutoMode;
  threadsFeedUserSet?: boolean;
  githubFeedEnabled: boolean;
  githubFeedTargetLang: ActiveTargetLang;
  githubFeedAutoMode: XFeedAutoMode;
  githubFeedAutoModeUserSet?: boolean;
  githubFeedUserSet?: boolean;
  catchupTargetLang: ActiveTargetLang;
}

export interface SecretSettings {
  apiKey: string;
}

export const DEFAULT_GLOBAL_SETTINGS: GlobalSettings = {
  enabled: true,
  uiLocale: 'en',
  quickLangs: ['en', 'id'],
  autoTranslateComments: true,
  autoOfferForeignChat: true,
  defaultSourceFilter: 'auto',
  displayMode: 'replace',
  showFloatingPill: true,
  hoverDelayMs: 250,
  antiIndoBakuGuard: true,
  provider: 'google-free',
  aiAssistProvider: 'gemini',
  byokModel: 'gemini-3.5-flash-lite',
  byokBaseUrl: 'https://api.openai.com/v1',
  deeplUsePro: false,
  enabledSites: {
    telegram: true,
    x: true,
    threads: true,
    discord: true,
    whatsapp: true,
    github: true,
  },
  xFeedEnabled: false,
  xFeedTargetLang: 'en',
  xFeedAutoMode: 'all-foreign',
  xFeedAutoModeUserSet: false,
  xFeedUserSet: false,
  threadsFeedEnabled: false,
  threadsFeedTargetLang: 'en',
  threadsFeedAutoMode: 'all-foreign',
  threadsFeedUserSet: false,
  githubFeedEnabled: false,
  githubFeedTargetLang: 'en',
  githubFeedAutoMode: 'all-foreign',
  githubFeedAutoModeUserSet: false,
  githubFeedUserSet: false,
  catchupTargetLang: 'en',
};

export const DEFAULT_SECRET_SETTINGS: SecretSettings = {
  apiKey: '',
};

export interface TranslateRequestMessage {
  type: 'TRANSLATE_REQUEST';
  text: string;
  targetLang: TranslationTargetCode;
  sourceHint?: string;
  glossary?: GlossaryEntry[];
}

export interface TranslateSuccessResponse {
  ok: true;
  translatedText: string;
  detectedSourceLang: string;
  provider: ProviderId;
  /** Part of the text is still in its source language; show it, but do not cache it. */
  incomplete?: boolean;
}

export interface TranslateErrorResponse {
  ok: false;
  error: string;
  retryable: boolean;
}

export type TranslateResponseMessage =
  | TranslateSuccessResponse
  | TranslateErrorResponse;

export interface ActiveChatState {
  supported: boolean;
  client: 'telegram-web-a' | 'telegram-web-k' | 'x-twitter' | 'threads-web' | 'discord-web' | 'whatsapp-web' | 'github-web' | 'unknown';
  siteId?: SiteId;
  mode?: 'chat' | 'feed';
  xFeedAutoMode?: XFeedAutoMode;
  quickLangs?: [ActiveTargetLang, ActiveTargetLang];
  uiLocale?: ResolvedUiLocale;
  chatKey: string | null;
  ruleKey: string | null;
  isCommentSection: boolean;
  title: string;
  targetLang: TargetLang;
  sourceFilter: SourceFilter;
  globalEnabled: boolean;
  translatedCount: number;
}

export interface AiAssistRequestMessage {
  type: 'AI_ASSIST_REQUEST';
  mode: AiAssistMode;
  text?: string;
  translatedText?: string;
  messages?: string[];
  chatTitle?: string;
  targetLang: ActiveTargetLang;
  glossary?: GlossaryEntry[];
}

export type AiAssistResponseMessage =
  | {
      ok: true;
      mode: AiAssistMode;
      provider: AiAssistProviderId;
      text: string;
      bullets?: string[];
      sentiment?: string;
    }
  | {
      ok: false;
      code: 'MISSING_KEY' | 'AUTH' | 'RATE_LIMIT' | 'NETWORK' | 'EMPTY';
      error: string;
      retryable: boolean;
    };

export interface GetActiveChatStateMessage {
  type: 'GET_ACTIVE_CHAT_STATE';
}

export interface CycleChatLanguageMessage {
  type: 'CYCLE_CHAT_LANGUAGE';
}

export interface ClearCacheMessage {
  type: 'CLEAR_CACHE';
}

export interface TranslateInputBoxMessage {
  type: 'TRANSLATE_INPUT_BOX';
  targetLang?: string;
}

export interface OpenOptionsPageMessage {
  type: 'OPEN_OPTIONS_PAGE';
  hash?: string;
}

export interface RunSmartCatchupMessage {
  type: 'RUN_SMART_CATCHUP';
}

export type RuntimeMessage =
  | TranslateRequestMessage
  | AiAssistRequestMessage
  | GetActiveChatStateMessage
  | CycleChatLanguageMessage
  | ClearCacheMessage
  | TranslateInputBoxMessage
  | OpenOptionsPageMessage
  | RunSmartCatchupMessage;
