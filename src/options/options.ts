import { buildBackupPayload, parseAndValidateBackup, type TeleGlossBackupV1 } from '../shared/backup';
import { createAvatarElement, resolveRuleAvatar } from '../shared/avatar-ui';
import { getBrowserApi } from '../shared/browser-api';
import { getAppVersion, type ChangelogRelease } from '../shared/changelog';
import { getLocalizedChangelogReleases } from './changelog-i18n';
import { normalizeGlossarySource } from '../shared/glossary';
import { getChatKeySiteId } from '../shared/hash';
import {
  UI_LOCALE_OPTIONS,
  applyDocumentI18n,
  getActiveUiLocale,
  isUiLocale,
  resolveUiLocale,
  setActiveUiLocale,
  t,
} from '../shared/i18n';
import {
  SUPPORTED_TARGET_LANGUAGES,
  getTargetLangOptionLabel,
  getTargetLangShort,
  isActiveTargetLang,
  normalizeActiveTargetLang,
  normalizeQuickLangs,
  normalizeTargetLang,
} from '../shared/languages';
import { installThemeTransitionSuppressor } from '../shared/motion';
import {
  bumpCacheEpoch,
  deleteChatRule,
  deleteGlossaryEntry,
  getChatAvatarsMap,
  getGlobalSettings,
  getGlossaryEntries,
  getSecretSettings,
  listChatRules,
  mergeChatRules,
  onChatAvatarsChanged,
  replaceAllChatRules,
  saveGlobalSettings,
  saveGlossaryEntries,
  saveSecretSettings,
  setChatRule,
  upsertGlossaryEntry,
} from '../shared/storage';
import type {
  ActiveTargetLang,
  AiAssistProviderId,
  AiAssistRequestMessage,
  AiAssistResponseMessage,
  ChatRule,
  DisplayMode,
  GlossaryEntry,
  ProviderId,
  SiteId,
  SourceFilter,
  TargetLang,
  TranslateResponseMessage,
  UiLocale,
  XFeedAutoMode,
} from '../shared/types';
import {
  KNOWN_DEFAULT_MODELS,
  detectAiPreset,
  filterChannelRules,
  findDuplicateChannelGroups,
  formatChannelKeyDisplay,
  formatFriendlyAiError,
  getAiPresetDefinition,
  getAiPresets,
  resolveOptionsTabFromHash,
  type AiPresetId,
  type OptionsTabId,
} from './options-helpers';

installThemeTransitionSuppressor();

const PAGE_SIZE = 10;
const SCROLL_TEST_SAMPLE = 'د29 | هدف أول لـ هال سيتي ضد بورنموث [1-0]';
const AI_TEST_SAMPLE = 'الحكم نايم في الفار اليوم، تضييع وقت عيني عينك!';

const toastHost = document.getElementById('toast-host') as HTMLElement;
const toastEl = document.getElementById('global-status') as HTMLElement;
const toastUndoBtn = document.getElementById('toast-undo') as HTMLButtonElement;
const toastCloseBtn = document.getElementById('toast-close') as HTMLButtonElement;

const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.nav-item[role="tab"]'));
const tabViews = Array.from(document.querySelectorAll<HTMLElement>('.tab-view[role="tabpanel"]'));
const navChannelsBadge = document.getElementById('nav-channels-badge') as HTMLElement | null;
const navGlossaryBadge = document.getElementById('nav-glossary-badge') as HTMLElement | null;
const navAiStatus = document.getElementById('nav-ai-status') as HTMLElement | null;
const sidebarUiLocaleSelect = document.getElementById('sidebar-ui-locale') as HTMLSelectElement;
const uiLocaleSelect = document.getElementById('ui-locale-select') as HTMLSelectElement;
const quickLang1Select = document.getElementById('quick-lang-1') as HTMLSelectElement;
const quickLang2Select = document.getElementById('quick-lang-2') as HTMLSelectElement;

const searchInput = document.getElementById('chat-search') as HTMLInputElement;
const channelToolbar = document.getElementById('channel-toolbar') as HTMLElement;
const channelSiteFiltersEl = document.getElementById('channel-site-filters') as HTMLElement;
const toggleShowOffBtn = document.getElementById('toggle-show-off') as HTMLButtonElement;
const cleanOffBtn = document.getElementById('clean-off-btn') as HTMLButtonElement;
const channelsDupBanner = document.getElementById('channels-dup-banner') as HTMLElement;
const channelsDupText = document.getElementById('channels-dup-text') as HTMLElement;
const mergeDupsBtn = document.getElementById('merge-dups-btn') as HTMLButtonElement;
const channelsCountEl = document.getElementById('channels-count') as HTMLElement;
const channelsEmpty = document.getElementById('channels-empty') as HTMLElement;
const channelsList = document.getElementById('channels-list') as HTMLElement;
const channelsPaginationEl = document.getElementById('channels-pagination') as HTMLElement;
const channelsPageInfoEl = document.getElementById('channels-page-info') as HTMLElement;
const channelsMoreBtn = document.getElementById('channels-more-btn') as HTMLButtonElement;
const channelsAllBtn = document.getElementById('channels-all-btn') as HTMLButtonElement;

const modeRadios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="display-mode"]'));
const defaultSourceSelect = document.getElementById('default-source-filter') as HTMLSelectElement;
const hoverDelayInput = document.getElementById('hover-delay') as HTMLInputElement;
const hoverDelayValue = document.getElementById('hover-delay-value') as HTMLElement;
const antiIndoGuardCheck = document.getElementById('anti-indo-guard') as HTMLInputElement;
const floatingPillCheck = document.getElementById('show-floating-pill') as HTMLInputElement;
const autoCommentsCheck = document.getElementById('auto-translate-comments') as HTMLInputElement;
const autoOfferCheck = document.getElementById('auto-offer-foreign-chat') as HTMLInputElement;

const glossaryCountEl = document.getElementById('glossary-count') as HTMLElement;
const glossaryForm = document.getElementById('glossary-form') as HTMLFormElement;
const glossarySourceInput = document.getElementById('glossary-source') as HTMLInputElement;
const glossaryModeSelect = document.getElementById('glossary-mode') as HTMLSelectElement;
const glossaryTargetWrap = document.getElementById('glossary-target-wrap') as HTMLElement;
const glossaryTargetInput = document.getElementById('glossary-target') as HTMLInputElement;
const glossaryScopeSelect = document.getElementById('glossary-scope') as HTMLSelectElement;
const glossaryLangSelect = document.getElementById('glossary-lang') as HTMLSelectElement;
const glossaryErrorEl = document.getElementById('glossary-error') as HTMLElement;
const glossaryEmptyEl = document.getElementById('glossary-empty') as HTMLElement;
const glossaryListEl = document.getElementById('glossary-list') as HTMLElement;

const exportConfigBtn = document.getElementById('export-config-btn') as HTMLButtonElement;
const importConfigBtn = document.getElementById('import-config-btn') as HTMLButtonElement;
const importFileInput = document.getElementById('import-file-input') as HTMLInputElement;
const importErrorEl = document.getElementById('import-error') as HTMLElement;
const importPreviewEl = document.getElementById('import-preview') as HTMLElement;
const importSummaryEl = document.getElementById('import-summary') as HTMLElement;
const importMergeBtn = document.getElementById('import-merge-btn') as HTMLButtonElement;
const importReplaceBtn = document.getElementById('import-replace-btn') as HTMLButtonElement;
const importCancelBtn = document.getElementById('import-cancel-btn') as HTMLButtonElement;

const statusDailyProviderEl = document.getElementById('status-daily-provider') as HTMLElement;
const statusAiBadgeEl = document.getElementById('status-ai-badge') as HTMLElement;
const statusAiDetailEl = document.getElementById('status-ai-detail') as HTMLElement;
const aiPresetGrid = document.getElementById('ai-preset-grid') as HTMLElement;
const aiGuideDetails = document.getElementById('ai-guide-details') as HTMLDetailsElement;
const aiGuideTitleEl = document.getElementById('ai-guide-title') as HTMLElement;
const aiGuideDescEl = document.getElementById('ai-guide-desc') as HTMLElement;
const aiGuideLinkEl = document.getElementById('ai-guide-link') as HTMLAnchorElement;
const aiGuideStepsEl = document.getElementById('ai-guide-steps') as HTMLOListElement;
const aiGuideNoteEl = document.getElementById('ai-guide-note') as HTMLElement;

const providerForm = document.getElementById('provider-form') as HTMLFormElement;
const dailyProviderDetails = document.getElementById('daily-provider-details') as HTMLDetailsElement;
const providerSelect = document.getElementById('provider-select') as HTMLSelectElement;
const aiAssistProviderSelect = document.getElementById('ai-assist-provider') as HTMLSelectElement;
const siteTelegramCheck = document.getElementById('site-telegram') as HTMLInputElement;
const siteXCheck = document.getElementById('site-x') as HTMLInputElement;
const siteThreadsCheck = document.getElementById('site-threads') as HTMLInputElement;
const siteDiscordCheck = document.getElementById('site-discord') as HTMLInputElement;
const siteWhatsappCheck = document.getElementById('site-whatsapp') as HTMLInputElement;
const siteGithubCheck = document.getElementById('site-github') as HTMLInputElement;
const xFeedAutoModeSelect = document.getElementById('x-feed-auto-mode') as HTMLSelectElement;
const xFeedTargetLangSelect = document.getElementById('x-feed-target-lang') as HTMLSelectElement;
const threadsFeedAutoModeSelect = document.getElementById('threads-feed-auto-mode') as HTMLSelectElement;
const threadsFeedTargetLangSelect = document.getElementById('threads-feed-target-lang') as HTMLSelectElement;
const githubFeedAutoModeSelect = document.getElementById('github-feed-auto-mode') as HTMLSelectElement;
const githubFeedTargetLangSelect = document.getElementById('github-feed-target-lang') as HTMLSelectElement;
const baseUrlWrap = document.getElementById('base-url-wrap') as HTMLElement;
const modelWrap = document.getElementById('model-wrap') as HTMLElement;
const deeplTierWrap = document.getElementById('deepl-tier-wrap') as HTMLElement;
const baseUrlInput = document.getElementById('byok-base-url') as HTMLInputElement;
const modelInput = document.getElementById('byok-model') as HTMLInputElement;
const deeplProCheck = document.getElementById('deepl-pro') as HTMLInputElement;
const apiKeyWrap = document.getElementById('api-key-wrap') as HTMLElement;
const apiKeyNoteEl = document.getElementById('api-key-note') as HTMLElement;
const apiKeyInput = document.getElementById('byok-api-key') as HTMLInputElement;
const toggleApiKeyBtn = document.getElementById('toggle-api-key-btn') as HTMLButtonElement;
const eyeIconOpen = document.getElementById('eye-icon-open') as unknown as SVGElement;
const eyeIconClosed = document.getElementById('eye-icon-closed') as unknown as SVGElement;
const testAiBtn = document.getElementById('test-ai-btn') as HTMLButtonElement;
const testProviderBtn = document.getElementById('test-provider-btn') as HTMLButtonElement;
const testResultBox = document.getElementById('test-result') as HTMLElement;
const testOrigLabelEl = document.getElementById('test-orig-label') as HTMLElement;
const testBadgeEl = document.getElementById('test-badge') as HTMLElement;
const testOutputEl = document.getElementById('test-output') as HTMLElement;
const testBulletsEl = document.getElementById('test-bullets') as HTMLUListElement;

const guideOpenAiBtn = document.getElementById('guide-open-ai-btn') as HTMLButtonElement | null;

const clearCacheBtn = document.getElementById('clear-cache-btn') as HTMLButtonElement;
const clearCacheConfirmWrap = document.getElementById('clear-cache-confirm-wrap') as HTMLElement;
const clearCacheConfirmBtn = document.getElementById('clear-cache-confirm') as HTMLButtonElement;
const clearCacheCancelBtn = document.getElementById('clear-cache-cancel') as HTMLButtonElement;
const optionsVersionBadge = document.getElementById('options-version-badge') as HTMLAnchorElement | null;
const changelogCurrentVersion = document.getElementById('changelog-current-version') as HTMLElement | null;
const changelogListEl = document.getElementById('changelog-list') as HTMLElement | null;

let allRules: ChatRule[] = [];
let allAvatars: Record<string, string> = {};
let allGlossary: GlossaryEntry[] = [];
let pendingBackup: TeleGlossBackupV1 | null = null;
let toastTimer: number | null = null;
let undoHandler: (() => Promise<void>) | null = null;

let activeTab: OptionsTabId = 'channels';
let channelSiteFilter: 'all' | SiteId = 'all';
let showOffChannels = false;
let offFilterInitialized = false;
let channelVisibleLimit = PAGE_SIZE;
let selectedPresetId: AiPresetId = 'gemini';
let currentUiLocalePref: UiLocale = 'en';
let currentQuickLangs: [ActiveTargetLang, ActiveTargetLang] = ['en', 'id'];

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function dismissToast(): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  undoHandler = null;
  toastUndoBtn.hidden = true;
  toastHost.setAttribute('data-open', 'false');
}

function notify(msg: string, opts?: { undoLabel?: string; onUndo?: () => Promise<void> }): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }

  toastEl.textContent = msg;
  if (opts?.onUndo) {
    undoHandler = opts.onUndo;
    toastUndoBtn.textContent = opts.undoLabel ?? t('btn_undo');
    toastUndoBtn.hidden = false;
  } else {
    undoHandler = null;
    toastUndoBtn.hidden = true;
  }

  toastHost.setAttribute('data-open', 'true');

  // Actionable Undo toasts stay open until acted on or dismissed (WCAG 2.2.2).
  if (!opts?.onUndo) {
    toastTimer = window.setTimeout(() => {
      dismissToast();
    }, 3200);
  }
}

toastUndoBtn.addEventListener('click', async () => {
  const fn = undoHandler;
  dismissToast();
  if (fn) {
    await fn();
  }
});

toastCloseBtn.addEventListener('click', dismissToast);

function setActiveTab(
  tabId: OptionsTabId,
  opts?: { updateHash?: boolean; scrollToId?: string },
): void {
  activeTab = tabId;
  for (const btn of tabButtons) {
    const isSelected = btn.dataset.tab === tabId;
    btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    btn.tabIndex = isSelected ? 0 : -1;
  }
  for (const view of tabViews) {
    view.hidden = view.id !== `view-${tabId}`;
  }

  if (opts?.updateHash) {
    const nextHash = `#${tabId}`;
    if (window.location.hash !== nextHash) {
      try {
        window.history.replaceState(null, '', nextHash);
      } catch {
        window.location.hash = nextHash;
      }
    }
  }

  if (opts?.scrollToId) {
    const target = document.getElementById(opts.scrollToId);
    target?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
}

for (const btn of tabButtons) {
  btn.addEventListener('click', () => {
    const next = (btn.dataset.tab as OptionsTabId | undefined) ?? 'channels';
    setActiveTab(next, { updateHash: true });
  });

  btn.addEventListener('keydown', (ev) => {
    const idx = tabButtons.indexOf(btn);
    if (idx === -1) return;
    let nextIdx = -1;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
      nextIdx = (idx + 1) % tabButtons.length;
    } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
      nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
    } else if (ev.key === 'Home') {
      nextIdx = 0;
    } else if (ev.key === 'End') {
      nextIdx = tabButtons.length - 1;
    }
    if (nextIdx >= 0) {
      ev.preventDefault();
      const targetBtn = tabButtons[nextIdx]!;
      const nextTab = (targetBtn.dataset.tab as OptionsTabId | undefined) ?? 'channels';
      targetBtn.focus();
      setActiveTab(nextTab, { updateHash: true });
    }
  });
}

window.addEventListener('hashchange', () => {
  const hash = window.location.hash.toLowerCase();
  const nextTab = resolveOptionsTabFromHash(hash);
  const scrollToId =
    hash === '#sec-changelog' || hash === '#changelog' ? 'sec-changelog-panel' : undefined;
  setActiveTab(nextTab, { scrollToId });
});

optionsVersionBadge?.addEventListener('click', (ev) => {
  ev.preventDefault();
  setActiveTab('data', { updateHash: true, scrollToId: 'sec-changelog-panel' });
});

guideOpenAiBtn?.addEventListener('click', () => {
  setActiveTab('ai', { updateHash: true });
  const activePresetBtn =
    aiPresetGrid.querySelector<HTMLButtonElement>(`.preset-card[data-preset="${selectedPresetId}"]`) ??
    apiKeyInput;
  activePresetBtn?.focus();
});

function syncDisplayModeUI(mode: DisplayMode): void {
  for (const radio of modeRadios) {
    const selected = radio.value === mode;
    radio.checked = selected;
    radio.closest('.mode-card')?.setAttribute('data-selected', selected ? 'true' : 'false');
  }
}

function renderPresetButtons(): void {
  aiPresetGrid.replaceChildren();
  for (const preset of getAiPresets()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-card';
    btn.dataset.preset = preset.id;
    btn.setAttribute('aria-pressed', preset.id === selectedPresetId ? 'true' : 'false');

    const name = document.createElement('span');
    name.className = 'preset-name';
    name.textContent = preset.name;

    const tag = document.createElement('span');
    tag.className = 'preset-tag';
    tag.textContent = preset.tag;

    btn.append(name, tag);
    btn.addEventListener('click', () => {
      applyPresetSelection(preset.id, { overwriteFields: true });
      aiGuideDetails.open = true;
    });
    aiPresetGrid.appendChild(btn);
  }
}

function renderPresetGuide(presetId: AiPresetId): void {
  const preset = getAiPresetDefinition(presetId);
  for (const btn of Array.from(aiPresetGrid.querySelectorAll<HTMLButtonElement>('.preset-card'))) {
    btn.setAttribute('aria-pressed', btn.dataset.preset === preset.id ? 'true' : 'false');
  }

  aiGuideTitleEl.textContent = t('ai_guide_prefix', { name: preset.name });
  aiGuideDescEl.textContent = preset.summary;
  aiGuideLinkEl.href = preset.docsUrl;
  aiGuideLinkEl.textContent = preset.docsLabel;

  aiGuideStepsEl.replaceChildren();
  for (const stepText of preset.steps) {
    const li = document.createElement('li');
    li.textContent = stepText;
    aiGuideStepsEl.appendChild(li);
  }

  aiGuideNoteEl.textContent = preset.note;
  apiKeyInput.placeholder = preset.apiKeyPlaceholder;

  if (!preset.needsApiKey) {
    apiKeyNoteEl.textContent = t('ai_key_ollama_note');
    apiKeyNoteEl.hidden = false;
  } else {
    apiKeyNoteEl.textContent = '';
    apiKeyNoteEl.hidden = true;
  }
}

function getEffectiveAiProvider(): AiAssistProviderId {
  const daily = providerSelect.value as ProviderId;
  const aiAssist = (aiAssistProviderSelect.value || 'gemini') as AiAssistProviderId;
  return daily === 'gemini' || daily === 'openai-compat' ? daily : aiAssist;
}

function updateAiStatusOverview(): void {
  const daily = providerSelect.value as ProviderId;
  const dailyLabels: Record<ProviderId, string> = {
    'google-free': t('ai_ov_daily_google'),
    gemini: t('ai_ov_daily_gemini'),
    'openai-compat': t('ai_ov_daily_openai'),
    deepl: t('ai_ov_daily_deepl'),
  };
  statusDailyProviderEl.textContent = dailyLabels[daily] ?? t('ai_ov_daily_google');

  const effectiveAi = getEffectiveAiProvider();
  const baseUrl = (baseUrlInput.value.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const isLocal = effectiveAi === 'openai-compat' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(baseUrl);
  const hasKey = Boolean(apiKeyInput.value.trim());
  const ready = hasKey || isLocal;
  const preset = getAiPresetDefinition(detectAiPreset(effectiveAi, baseUrl));
  const model =
    modelInput.value.trim() ||
    (effectiveAi === 'gemini' ? 'gemini-3.5-flash-lite' : preset.defaultModel);

  statusAiBadgeEl.setAttribute('data-state', ready ? 'ready' : 'idle');
  statusAiBadgeEl.textContent = t(ready ? 'ai_ov_ai_ready' : 'ai_ov_ai_idle');
  statusAiDetailEl.textContent = ready ? `${preset.name} (${model})` : t('ai_ov_ai_unset');

  if (navAiStatus) {
    navAiStatus.setAttribute('data-active', ready ? 'true' : 'false');
    navAiStatus.textContent = t(ready ? 'opt_nav_ai_ready' : 'opt_nav_ai_free');
  }
}

function applyPresetSelection(
  presetId: AiPresetId,
  opts?: { overwriteFields?: boolean },
): void {
  const preset = getAiPresetDefinition(presetId);
  selectedPresetId = preset.id;

  const daily = providerSelect.value as ProviderId;
  aiAssistProviderSelect.value = preset.aiAssistProvider;
  if ((daily === 'gemini' || daily === 'openai-compat') && daily !== preset.aiAssistProvider) {
    providerSelect.value = preset.aiAssistProvider;
  }

  if (opts?.overwriteFields) {
    if (preset.aiAssistProvider === 'openai-compat') {
      baseUrlInput.value = preset.baseUrl;
    }
    modelInput.value = preset.defaultModel;
  }

  updateProviderFieldVisibility(providerSelect.value as ProviderId, { keepPreset: true });
}

function updateProviderFieldVisibility(
  provider: ProviderId,
  opts?: { keepPreset?: boolean; allowModelReplace?: boolean },
): void {
  const aiProvider = (aiAssistProviderSelect.value || 'gemini') as AiAssistProviderId;
  const effectiveLlm = provider === 'gemini' || provider === 'openai-compat' ? provider : aiProvider;
  const isDailyByok = provider !== 'google-free';

  if (!opts?.keepPreset) {
    selectedPresetId = detectAiPreset(effectiveLlm, baseUrlInput.value);
  }

  baseUrlWrap.hidden =
    provider === 'openai-compat' || (!isDailyByok && aiProvider === 'openai-compat') ? false : true;
  modelWrap.hidden = provider === 'deepl';
  deeplTierWrap.hidden = provider !== 'deepl';

  const currentModel = modelInput.value.trim();
  const isKnownDefault = KNOWN_DEFAULT_MODELS.has(currentModel);
  const preset = getAiPresetDefinition(selectedPresetId);

  if (effectiveLlm === 'gemini') {
    if (!currentModel || (opts?.allowModelReplace && (isKnownDefault || !/gemini/i.test(currentModel)))) {
      modelInput.value = 'gemini-3.5-flash-lite';
    }
  } else {
    if (!baseUrlInput.value.trim()) {
      baseUrlInput.value = preset.baseUrl || 'https://api.openai.com/v1';
    }
    if (!currentModel || (opts?.allowModelReplace && (isKnownDefault || /^gemini-/i.test(currentModel)))) {
      modelInput.value = preset.aiAssistProvider === 'openai-compat' ? preset.defaultModel : 'gpt-4o-mini';
    }
  }

  renderPresetGuide(selectedPresetId);
  updateAiStatusOverview();
}

function getRequiredOriginForProvider(provider: ProviderId | AiAssistProviderId): string | null {
  if (provider === 'google-free') return null;
  if (provider === 'gemini') return 'https://generativelanguage.googleapis.com/*';
  if (provider === 'deepl') {
    return deeplProCheck.checked ? 'https://api.deepl.com/*' : 'https://api-free.deepl.com/*';
  }
  try {
    const u = new URL(baseUrlInput.value.trim() || 'https://api.openai.com/v1');
    return `${u.origin}/*`;
  } catch {
    return null;
  }
}

function buildTrashIcon(): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = (d: string) => {
    const el = document.createElementNS(ns, 'path');
    el.setAttribute('d', d);
    svg.appendChild(el);
  };
  const poly = document.createElementNS(ns, 'polyline');
  poly.setAttribute('points', '3 6 5 6 21 6');
  svg.appendChild(poly);
  path('M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6');
  path('M10 11v6');
  path('M14 11v6');
  path('M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2');
  return svg;
}

function renderSiteFilterPills(): void {
  const counts: Record<SiteId, number> = {
    telegram: 0,
    x: 0,
    threads: 0,
    discord: 0,
    whatsapp: 0,
    github: 0,
  };
  for (const rule of allRules) {
    const s = rule.siteId ?? getChatKeySiteId(rule.chatKey);
    counts[s] = (counts[s] ?? 0) + 1;
  }

  channelSiteFiltersEl.replaceChildren();
  const defs: Array<{ id: 'all' | SiteId; label: string; count: number }> = [
    { id: 'all', label: t('lang_all'), count: allRules.length },
    { id: 'telegram', label: 'Telegram', count: counts.telegram },
    { id: 'discord', label: 'Discord', count: counts.discord },
    { id: 'whatsapp', label: 'WhatsApp', count: counts.whatsapp },
    { id: 'x', label: 'X', count: counts.x },
    { id: 'threads', label: 'Threads', count: counts.threads },
    { id: 'github', label: 'GitHub', count: counts.github },
  ];

  for (const def of defs) {
    if (def.id !== 'all' && def.count === 0 && channelSiteFilter !== def.id) {
      continue;
    }
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'filter-pill';
    pill.setAttribute('aria-pressed', channelSiteFilter === def.id ? 'true' : 'false');
    pill.textContent = `${def.label} (${def.count})`;
    pill.addEventListener('click', () => {
      channelSiteFilter = def.id;
      channelVisibleLimit = PAGE_SIZE;
      renderChannels();
    });
    channelSiteFiltersEl.appendChild(pill);
  }
}

function renderChannels(): void {
  const activeCount = allRules.filter((r) => r.targetLang !== 'off').length;
  const offCount = allRules.length - activeCount;

  if (!offFilterInitialized && allRules.length > 0) {
    showOffChannels = activeCount === 0;
    offFilterInitialized = true;
  } else if (allRules.length === 0) {
    offFilterInitialized = false;
    showOffChannels = false;
  }

  channelsCountEl.hidden = allRules.length === 0;
  channelsCountEl.textContent = String(allRules.length);

  if (navChannelsBadge) {
    navChannelsBadge.hidden = allRules.length === 0;
    navChannelsBadge.textContent = String(activeCount);
  }

  channelToolbar.hidden = allRules.length === 0;
  renderSiteFilterPills();

  toggleShowOffBtn.hidden = offCount === 0;
  toggleShowOffBtn.textContent = t('ch_toggle_off', { count: offCount });
  toggleShowOffBtn.setAttribute('aria-pressed', showOffChannels ? 'true' : 'false');
  cleanOffBtn.hidden = offCount === 0;
  cleanOffBtn.textContent = t('ch_clean_off', { count: offCount });

  const dupGroups = findDuplicateChannelGroups(allRules);
  const dupDropCount = dupGroups.reduce((sum, g) => sum + g.drop.length, 0);
  if (dupDropCount > 0) {
    channelsDupBanner.hidden = false;
    channelsDupText.textContent = t('ch_dup_banner', {
      drops: dupDropCount,
      groups: dupGroups.length,
    });
  } else {
    channelsDupBanner.hidden = true;
  }

  const queryRaw = searchInput.value.trim();
  const filtered = filterChannelRules(allRules, {
    query: queryRaw,
    site: channelSiteFilter,
    includeOff: showOffChannels,
  });

  channelsList.replaceChildren();
  channelsEmpty.hidden = allRules.length > 0;

  if (allRules.length > 0 && filtered.length === 0) {
    channelsPaginationEl.hidden = true;
    const box = document.createElement('div');
    box.className = 'filter-empty';

    const noMatch = document.createElement('p');
    noMatch.className = 'muted';
    if (queryRaw) {
      noMatch.textContent = t('ch_filter_empty_query', { query: queryRaw });
    } else if (!showOffChannels && offCount > 0) {
      noMatch.textContent = t('ch_filter_empty_off');
    } else {
      noMatch.textContent = t('ch_filter_empty_site');
    }

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'filter-empty-actions';

    if (queryRaw || channelSiteFilter !== 'all') {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn ghost btn-sm';
      resetBtn.textContent = t('ch_reset_filter');
      resetBtn.addEventListener('click', () => {
        searchInput.value = '';
        channelSiteFilter = 'all';
        channelVisibleLimit = PAGE_SIZE;
        renderChannels();
        searchInput.focus();
      });
      actionsWrap.appendChild(resetBtn);
    }

    if (!showOffChannels && offCount > 0) {
      const showOffBtn = document.createElement('button');
      showOffBtn.type = 'button';
      showOffBtn.className = 'btn ghost btn-sm';
      showOffBtn.textContent = t('ch_show_off_btn', { count: offCount });
      showOffBtn.addEventListener('click', () => {
        showOffChannels = true;
        renderChannels();
      });
      actionsWrap.appendChild(showOffBtn);
    }

    box.append(noMatch, actionsWrap);
    channelsList.appendChild(box);
    return;
  }

  const visible = filtered.slice(0, channelVisibleLimit);
  if (filtered.length > visible.length) {
    channelsPaginationEl.hidden = false;
    channelsPageInfoEl.textContent = t('ch_page_info', {
      shown: visible.length,
      total: filtered.length,
    });
    const remaining = filtered.length - visible.length;
    channelsMoreBtn.textContent = t('ch_more_btn', {
      count: remaining < PAGE_SIZE ? remaining : PAGE_SIZE,
    });
  } else {
    channelsPaginationEl.hidden = true;
  }

  for (const rule of visible) {
    const row = document.createElement('div');
    row.className = 'channel-row';
    row.setAttribute('role', 'listitem');

    const info = document.createElement('div');
    info.className = 'channel-info';

    const avatarEl = createAvatarElement({
      title: rule.title,
      seedKey: rule.chatKey,
      dataUrl: resolveRuleAvatar(rule, allAvatars, allRules),
      size: 'md',
    });

    const textCol = document.createElement('div');
    textCol.className = 'channel-text';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'channel-title';
    titleWrap.title = rule.title;
    const titleBdi = document.createElement('bdi');
    titleBdi.setAttribute('dir', 'auto');
    titleBdi.textContent = rule.title;
    titleWrap.appendChild(titleBdi);

    const subRow = document.createElement('div');
    subRow.className = 'channel-sub';
    const siteId: SiteId = rule.siteId ?? getChatKeySiteId(rule.chatKey);
    const siteBadge = document.createElement('span');
    siteBadge.className = 'chip';
    siteBadge.textContent =
      siteId === 'x'
        ? 'X'
        : siteId === 'threads'
          ? 'Threads'
          : siteId === 'github'
            ? 'GitHub'
            : siteId === 'discord'
              ? 'Discord'
              : siteId === 'whatsapp'
                ? 'WhatsApp'
                : 'Telegram';
    const key = document.createElement('div');
    key.className = 'channel-key';
    key.textContent = formatChannelKeyDisplay(rule.chatKey);
    key.title = rule.chatKey;
    subRow.append(siteBadge, key);
    textCol.append(titleWrap, subRow);
    info.append(avatarEl, textCol);

    const langSelect = document.createElement('select');
    langSelect.className = 'select';
    langSelect.setAttribute('aria-label', t('ch_row_target_aria', { title: rule.title }));
    const offOpt = document.createElement('option');
    offOpt.value = 'off';
    offOpt.textContent = t('lang_original_off');
    langSelect.appendChild(offOpt);
    for (const meta of SUPPORTED_TARGET_LANGUAGES) {
      const opt = document.createElement('option');
      opt.value = meta.code;
      opt.textContent = getTargetLangOptionLabel(meta.code);
      langSelect.appendChild(opt);
    }
    langSelect.value = normalizeTargetLang(rule.targetLang) ?? 'off';
    langSelect.addEventListener('change', async () => {
      const nextTarget = normalizeTargetLang(langSelect.value) ?? 'off';
      await setChatRule(rule.chatKey, {
        siteId: rule.siteId,
        title: rule.title,
        targetLang: nextTarget,
        sourceFilter: rule.sourceFilter,
      });
      allRules = await listChatRules();
      renderChannels();
      notify(t('ch_toast_rule_updated', { title: rule.title }));
    });

    const filterSelect = document.createElement('select');
    filterSelect.className = 'select';
    filterSelect.setAttribute('aria-label', t('ch_row_filter_aria', { title: rule.title }));
    for (const [val, label] of [
      ['inherit', t('ch_row_filter_inherit')],
      ['auto', t('ch_row_filter_auto')],
      ['non-latin', t('ch_row_filter_non_latin')],
      ['ar', t('ch_row_filter_ar')],
    ] as const) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      filterSelect.appendChild(opt);
    }
    filterSelect.value = rule.sourceFilter ?? 'inherit';
    filterSelect.addEventListener('change', async () => {
      const sf = filterSelect.value === 'inherit' ? undefined : (filterSelect.value as SourceFilter);
      await setChatRule(rule.chatKey, {
        siteId: rule.siteId,
        title: rule.title,
        targetLang: rule.targetLang,
        sourceFilter: sf,
      });
      allRules = await listChatRules();
      notify(t('ch_toast_filter_updated', { title: rule.title }));
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-icon-danger';
    delBtn.title = t('ch_row_delete_title');
    delBtn.setAttribute('aria-label', t('ch_row_delete_aria', { title: rule.title }));
    delBtn.appendChild(buildTrashIcon());
    delBtn.addEventListener('click', async () => {
      const deletedSnapshot: ChatRule = { ...rule };
      row.setAttribute('data-removing', 'true');
      delBtn.disabled = true;

      if (!prefersReducedMotion()) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 150));
      }

      await deleteChatRule(deletedSnapshot.chatKey);
      allRules = await listChatRules();
      renderChannels();
      populateGlossaryScopeSelect();

      notify(t('ch_toast_deleted', { title: deletedSnapshot.title }), {
        undoLabel: t('btn_undo'),
        onUndo: async () => {
          await setChatRule(deletedSnapshot.chatKey, {
            siteId: deletedSnapshot.siteId,
            title: deletedSnapshot.title,
            targetLang: deletedSnapshot.targetLang,
            sourceFilter: deletedSnapshot.sourceFilter,
          });
          allRules = await listChatRules();
          renderChannels();
          populateGlossaryScopeSelect();
          notify(t('ch_toast_restored', { title: deletedSnapshot.title }));
        },
      });
    });

    row.append(info, langSelect, filterSelect, delBtn);
    channelsList.appendChild(row);
  }
}

toggleShowOffBtn.addEventListener('click', () => {
  showOffChannels = !showOffChannels;
  channelVisibleLimit = PAGE_SIZE;
  renderChannels();
});

cleanOffBtn.addEventListener('click', async () => {
  const snapshot = allRules.map((r) => ({ ...r }));
  const offCount = snapshot.filter((r) => r.targetLang === 'off').length;
  if (offCount === 0) return;
  const remaining = snapshot.filter((r) => r.targetLang !== 'off');

  await replaceAllChatRules(remaining);
  allRules = await listChatRules();
  showOffChannels = false;
  channelVisibleLimit = PAGE_SIZE;
  renderChannels();
  populateGlossaryScopeSelect();

  notify(t('ch_toast_cleaned_off', { count: offCount }), {
    undoLabel: t('btn_undo'),
    onUndo: async () => {
      await replaceAllChatRules(snapshot);
      allRules = await listChatRules();
      renderChannels();
      populateGlossaryScopeSelect();
      notify(t('ch_toast_restored_off', { count: offCount }));
    },
  });
});

mergeDupsBtn.addEventListener('click', async () => {
  const dupGroups = findDuplicateChannelGroups(allRules);
  const dropKeys = new Set<string>();
  for (const group of dupGroups) {
    for (const item of group.drop) {
      dropKeys.add(item.chatKey);
    }
  }
  if (dropKeys.size === 0) return;

  const snapshot = allRules.map((r) => ({ ...r }));
  const remaining = snapshot.filter((r) => !dropKeys.has(r.chatKey));

  await replaceAllChatRules(remaining);
  allRules = await listChatRules();
  renderChannels();
  populateGlossaryScopeSelect();

  notify(t('ch_toast_merged_dups', { count: dropKeys.size }), {
    undoLabel: t('btn_undo'),
    onUndo: async () => {
      await replaceAllChatRules(snapshot);
      allRules = await listChatRules();
      renderChannels();
      populateGlossaryScopeSelect();
      notify(t('ch_toast_restored_dups'));
    },
  });
});

channelsMoreBtn.addEventListener('click', () => {
  channelVisibleLimit += PAGE_SIZE;
  renderChannels();
});

channelsAllBtn.addEventListener('click', () => {
  channelVisibleLimit = allRules.length + PAGE_SIZE;
  renderChannels();
});

function populateGlossaryScopeSelect(): void {
  const prevValue = glossaryScopeSelect.value || 'global';
  glossaryScopeSelect.replaceChildren();

  const globalOpt = document.createElement('option');
  globalOpt.value = 'global';
  globalOpt.textContent = t('glo_scope_global');
  glossaryScopeSelect.appendChild(globalOpt);

  for (const rule of allRules) {
    if (!rule.chatKey || rule.chatKey.startsWith('comment:')) continue;
    const opt = document.createElement('option');
    opt.value = rule.chatKey;
    opt.textContent = `${rule.title} (${formatChannelKeyDisplay(rule.chatKey)})`;
    glossaryScopeSelect.appendChild(opt);
  }

  const stillValid = Array.from(glossaryScopeSelect.options).some((o) => o.value === prevValue);
  glossaryScopeSelect.value = stillValid ? prevValue : 'global';
}

function populateUiLocaleSelects(): void {
  for (const sel of [sidebarUiLocaleSelect, uiLocaleSelect]) {
    const prev = sel.value;
    sel.replaceChildren();
    for (const optDef of UI_LOCALE_OPTIONS) {
      const opt = document.createElement('option');
      opt.value = optDef.value;
      opt.textContent = optDef.label;
      sel.appendChild(opt);
    }
    sel.value = isUiLocale(prev) ? prev : currentUiLocalePref;
  }
}

function populateQuickLangSelects(): void {
  const targets: Array<[HTMLSelectElement, ActiveTargetLang]> = [
    [quickLang1Select, currentQuickLangs[0]],
    [quickLang2Select, currentQuickLangs[1]],
  ];
  for (const [sel, val] of targets) {
    sel.replaceChildren();
    for (const meta of SUPPORTED_TARGET_LANGUAGES) {
      const opt = document.createElement('option');
      opt.value = meta.code;
      opt.textContent = getTargetLangOptionLabel(meta.code);
      sel.appendChild(opt);
    }
    sel.value = val;
  }
}

function populateFeedLangSelect(sel: HTMLSelectElement): void {
  const prev = sel.value || 'off';
  sel.replaceChildren();
  const offOpt = document.createElement('option');
  offOpt.value = 'off';
  offOpt.textContent = t('gen_feed_off_option');
  sel.appendChild(offOpt);
  for (const meta of SUPPORTED_TARGET_LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = meta.code;
    opt.textContent = getTargetLangOptionLabel(meta.code);
    sel.appendChild(opt);
  }
  const normalized = normalizeTargetLang(prev);
  sel.value = normalized ?? 'off';
}

function populateGlossaryLangSelect(): void {
  const prev = glossaryLangSelect.value || 'all';
  glossaryLangSelect.replaceChildren();
  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = t('glo_lang_all');
  glossaryLangSelect.appendChild(allOpt);
  for (const meta of SUPPORTED_TARGET_LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = meta.code;
    opt.textContent = getTargetLangOptionLabel(meta.code);
    glossaryLangSelect.appendChild(opt);
  }
  glossaryLangSelect.value = isActiveTargetLang(prev) ? prev : 'all';
}

function applyUiLocaleAndRender(pref: UiLocale): void {
  currentUiLocalePref = pref;
  const resolved = resolveUiLocale(pref);
  setActiveUiLocale(resolved);
  applyDocumentI18n(document, resolved);
  document.title = t('opt_page_title');

  populateUiLocaleSelects();
  sidebarUiLocaleSelect.value = pref;
  uiLocaleSelect.value = pref;

  populateFeedLangSelect(xFeedTargetLangSelect);
  populateFeedLangSelect(threadsFeedTargetLangSelect);
  populateFeedLangSelect(githubFeedTargetLangSelect);
  populateGlossaryScopeSelect();
  populateGlossaryLangSelect();

  toggleApiKeyBtn.setAttribute(
    'aria-label',
    t(apiKeyInput.type === 'text' ? 'ai_key_hide_aria' : 'ai_key_show_aria'),
  );

  renderPresetButtons();
  updateProviderFieldVisibility(providerSelect.value as ProviderId, { keepPreset: true });
  renderChannels();
  renderGlossary();
  renderChangelog();
}

async function handleUiLocaleChange(raw: string): Promise<void> {
  const nextLocale: UiLocale = isUiLocale(raw) ? raw : 'en';
  await saveGlobalSettings({ uiLocale: nextLocale });
  applyUiLocaleAndRender(nextLocale);
  notify(t('gen_toast_locale'));
}

async function handleQuickLangChange(slot: 0 | 1): Promise<void> {
  const next0 = normalizeActiveTargetLang(quickLang1Select.value, 'en');
  const next1 = normalizeActiveTargetLang(quickLang2Select.value, 'id');
  const prev0 = currentQuickLangs[0];
  const prev1 = currentQuickLangs[1];

  let final0 = next0;
  let final1 = next1;
  if (next0 === next1) {
    if (slot === 0) {
      final1 = prev0 !== next0 ? prev0 : next0 === 'en' ? 'id' : 'en';
    } else {
      final0 = prev1 !== next1 ? prev1 : next1 === 'en' ? 'id' : 'en';
    }
  }

  currentQuickLangs = normalizeQuickLangs([final0, final1]);
  populateQuickLangSelects();
  await saveGlobalSettings({ quickLangs: currentQuickLangs });
  notify(t('gen_toast_quick_langs'));
}

function syncGlossaryTargetField(): void {
  const isProtect = glossaryModeSelect.value === 'protect';
  glossaryTargetWrap.hidden = isProtect;
  glossaryTargetInput.disabled = isProtect;
  glossaryTargetInput.required = !isProtect;
}

function formatScopeLabel(scope: string): string {
  if (!scope || scope === 'global') return 'Global';
  const match = allRules.find((r) => r.chatKey === scope);
  return match ? match.title : scope;
}

function renderGlossary(): void {
  glossaryCountEl.hidden = allGlossary.length === 0;
  glossaryCountEl.textContent = String(allGlossary.length);
  if (navGlossaryBadge) {
    navGlossaryBadge.hidden = allGlossary.length === 0;
    navGlossaryBadge.textContent = String(allGlossary.length);
  }
  glossaryListEl.replaceChildren();
  glossaryEmptyEl.hidden = allGlossary.length > 0;

  for (const entry of allGlossary) {
    const row = document.createElement('div');
    row.className = 'glossary-row';
    row.setAttribute('role', 'listitem');

    const main = document.createElement('div');
    main.className = 'glossary-main';

    const pair = document.createElement('div');
    pair.className = 'glossary-pair';

    const src = document.createElement('bdi');
    src.className = 'glossary-src';
    src.setAttribute('dir', 'auto');
    src.textContent = entry.source;
    pair.appendChild(src);

    if (entry.mode === 'protect') {
      const chip = document.createElement('span');
      chip.className = 'chip accent';
      chip.textContent = t('glo_chip_protect');
      pair.appendChild(chip);
    } else {
      const arrow = document.createElement('span');
      arrow.className = 'glossary-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '\u2192';
      const dst = document.createElement('bdi');
      dst.className = 'glossary-dst';
      dst.setAttribute('dir', 'auto');
      dst.textContent = entry.target;
      pair.append(arrow, dst);
    }

    const chips = document.createElement('div');
    chips.className = 'glossary-chips';

    const scopeChip = document.createElement('span');
    scopeChip.className = 'chip';
    scopeChip.textContent = formatScopeLabel(entry.scope);
    chips.appendChild(scopeChip);

    const langChip = document.createElement('span');
    langChip.className = 'chip';
    langChip.textContent =
      !entry.targetLang || entry.targetLang === 'all'
        ? t('lang_all')
        : getTargetLangShort(entry.targetLang);
    chips.appendChild(langChip);

    main.append(pair, chips);

    const actions = document.createElement('div');
    actions.className = 'glossary-actions';

    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'switch';
    const toggleInput = document.createElement('input');
    toggleInput.type = 'checkbox';
    toggleInput.checked = entry.enabled;
    toggleInput.setAttribute('role', 'switch');
    toggleInput.setAttribute('aria-label', t('glo_toggle_aria', { source: entry.source }));
    const toggleTrack = document.createElement('span');
    toggleTrack.className = 'switch-track';
    toggleTrack.setAttribute('aria-hidden', 'true');
    toggleLabel.append(toggleInput, toggleTrack);

    toggleInput.addEventListener('change', async () => {
      allGlossary = await upsertGlossaryEntry({
        id: entry.id,
        source: entry.source,
        target: entry.target,
        mode: entry.mode,
        scope: entry.scope,
        targetLang: entry.targetLang,
        enabled: toggleInput.checked,
      });
      renderGlossary();
      notify(t(toggleInput.checked ? 'glo_toast_enabled' : 'glo_toast_disabled', { source: entry.source }));
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn danger btn-sm';
    delBtn.textContent = t('btn_delete');
    delBtn.setAttribute('aria-label', t('glo_delete_aria', { source: entry.source }));
    delBtn.addEventListener('click', async () => {
      const snapshot: GlossaryEntry = { ...entry };
      allGlossary = await deleteGlossaryEntry(snapshot.id);
      renderGlossary();
      notify(t('glo_toast_deleted', { source: snapshot.source }), {
        undoLabel: t('btn_undo'),
        onUndo: async () => {
          allGlossary = await upsertGlossaryEntry(snapshot);
          renderGlossary();
          notify(t('glo_toast_restored', { source: snapshot.source }));
        },
      });
    });

    actions.append(toggleLabel, delBtn);
    row.append(main, actions);
    glossaryListEl.appendChild(row);
  }
}

function appendFormattedInline(parent: HTMLElement, text: string): void {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
    }
    const token = match[0]!;
    if (token.startsWith('**') && token.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2);
      parent.appendChild(strong);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const code = document.createElement('code');
      code.textContent = token.slice(1, -1);
      parent.appendChild(code);
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

function getSectionMeta(heading: string): { label: string; kind: string } {
  const lower = heading.trim().toLowerCase();
  if (lower === 'added') return { label: t('changelog_sec_added'), kind: 'added' };
  if (lower === 'changed') return { label: t('changelog_sec_changed'), kind: 'changed' };
  if (lower === 'fixed') return { label: t('changelog_sec_fixed'), kind: 'fixed' };
  if (lower.startsWith('planned')) {
    const parenMatch = heading.match(/\(([^)]+)\)/);
    const suffix = parenMatch?.[1] ? ` (${parenMatch[1]})` : '';
    return { label: `${t('changelog_roadmap')}${suffix}`, kind: 'planned' };
  }
  return { label: heading, kind: 'changed' };
}

function buildReleaseCard(
  release: ChangelogRelease,
  isLatestShipped: boolean,
  expandedVersions: Set<string> | null,
): HTMLDetailsElement {
  const details = document.createElement('details');
  details.className = 'release-card';
  details.setAttribute('data-release-version', release.version);
  details.open = expandedVersions ? expandedVersions.has(release.version) : isLatestShipped;

  const summary = document.createElement('summary');
  summary.className = 'release-summary';

  const meta = document.createElement('div');
  meta.className = 'release-meta';

  const verEl = document.createElement('span');
  verEl.className = 'release-ver';
  verEl.textContent = release.isUnreleased ? t('changelog_unreleased') : `v${release.version}`;
  meta.appendChild(verEl);

  if (isLatestShipped) {
    const tag = document.createElement('span');
    tag.className = 'release-tag latest';
    tag.textContent = t('changelog_latest');
    meta.appendChild(tag);
  } else if (release.isUnreleased) {
    const tag = document.createElement('span');
    tag.className = 'release-tag planned';
    tag.textContent = t('changelog_roadmap');
    meta.appendChild(tag);
  }

  if (release.date) {
    const dateEl = document.createElement('span');
    dateEl.className = 'release-date';
    dateEl.textContent = release.date;
    meta.appendChild(dateEl);
  }

  const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  chevron.setAttribute('class', 'release-chevron');
  chevron.setAttribute('width', '16');
  chevron.setAttribute('height', '16');
  chevron.setAttribute('viewBox', '0 0 24 24');
  chevron.setAttribute('fill', 'none');
  chevron.setAttribute('stroke', 'currentColor');
  chevron.setAttribute('stroke-width', '2');
  chevron.setAttribute('stroke-linecap', 'round');
  chevron.setAttribute('stroke-linejoin', 'round');
  chevron.setAttribute('aria-hidden', 'true');
  const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  poly.setAttribute('points', '6 9 12 15 18 9');
  chevron.appendChild(poly);

  summary.append(meta, chevron);
  details.appendChild(summary);

  const body = document.createElement('div');
  body.className = 'release-body';

  if (release.summary) {
    const desc = document.createElement('p');
    desc.className = 'release-desc';
    appendFormattedInline(desc, release.summary);
    body.appendChild(desc);
  }

  for (const section of release.sections) {
    if (section.items.length === 0) continue;
    const secEl = document.createElement('div');
    secEl.className = 'release-section';

    const secMeta = getSectionMeta(section.heading);
    const pill = document.createElement('span');
    pill.className = `section-pill ${secMeta.kind}`;
    pill.textContent = secMeta.label;
    secEl.appendChild(pill);

    const ul = document.createElement('ul');
    ul.className = 'release-items';
    for (const item of section.items) {
      const li = document.createElement('li');
      if (item.lead) {
        const strong = document.createElement('strong');
        appendFormattedInline(strong, `${item.lead}: `);
        li.appendChild(strong);
      }
      appendFormattedInline(li, item.text);
      ul.appendChild(li);
    }
    secEl.appendChild(ul);
    body.appendChild(secEl);
  }

  details.appendChild(body);
  return details;
}

function renderChangelog(): void {
  const versionText = `v${getAppVersion()}`;
  if (optionsVersionBadge) optionsVersionBadge.textContent = versionText;
  if (changelogCurrentVersion) changelogCurrentVersion.textContent = versionText;
  if (!changelogListEl) return;

  const existingCards = changelogListEl.querySelectorAll<HTMLDetailsElement>('.release-card[data-release-version]');
  const expandedVersions =
    existingCards.length > 0
      ? new Set(
          Array.from(existingCards)
            .filter((el) => el.open)
            .map((el) => el.getAttribute('data-release-version') ?? '')
            .filter(Boolean),
        )
      : null;

  changelogListEl.textContent = '';
  const allReleases = getLocalizedChangelogReleases(getActiveUiLocale());
  const shipped = allReleases.filter((r) => !r.isUnreleased);
  const unreleased = allReleases.filter((r) => r.isUnreleased);
  const ordered = [...shipped, ...unreleased];

  if (ordered.length === 0) {
    const emptyNote = document.createElement('p');
    emptyNote.className = 'muted';
    emptyNote.textContent = t('data_changelog_desc');
    changelogListEl.appendChild(emptyNote);
    return;
  }

  ordered.forEach((rel, idx) => {
    const isLatestShipped = !rel.isUnreleased && idx === 0;
    changelogListEl.appendChild(buildReleaseCard(rel, isLatestShipped, expandedVersions));
  });
}

async function persistProviderSettings(opts?: {
  silent?: boolean;
  forceAiOrigin?: boolean;
}): Promise<boolean> {
  const provider = providerSelect.value as ProviderId;
  const aiAssistProvider = aiAssistProviderSelect.value as AiAssistProviderId;
  const apiKeyTrimmed = apiKeyInput.value.trim();
  const baseUrlTrimmed = baseUrlInput.value.trim() || 'https://api.openai.com/v1';

  const originTargets = new Set<string>();
  const dailyOrigin = getRequiredOriginForProvider(provider);
  if (dailyOrigin) originTargets.add(dailyOrigin);

  const isLocalOllama =
    aiAssistProvider === 'openai-compat' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(baseUrlTrimmed);

  if (opts?.forceAiOrigin || apiKeyTrimmed || isLocalOllama) {
    const aiOrigin = getRequiredOriginForProvider(aiAssistProvider);
    if (aiOrigin) originTargets.add(aiOrigin);
  }

  for (const origin of originTargets) {
    const granted = await getBrowserApi().requestOriginPermission(origin);
    if (!granted) {
      notify(t('ai_toast_perm_denied'));
      return false;
    }
  }

  const effectiveLlm =
    provider === 'gemini' || provider === 'openai-compat' ? provider : aiAssistProvider;
  const preset = getAiPresetDefinition(detectAiPreset(effectiveLlm, baseUrlTrimmed));
  const fallbackModel =
    effectiveLlm === 'gemini' ? 'gemini-3.5-flash-lite' : preset.defaultModel || 'gpt-4o-mini';

  await saveGlobalSettings({
    provider,
    aiAssistProvider,
    byokBaseUrl: baseUrlTrimmed,
    byokModel: modelInput.value.trim() || fallbackModel,
    deeplUsePro: deeplProCheck.checked,
  });
  await saveSecretSettings({ apiKey: apiKeyTrimmed });
  updateAiStatusOverview();

  if (!opts?.silent) {
    notify(t('ai_toast_saved'));
  }
  return true;
}

async function init(): Promise<void> {
  const [settings, secrets, rules, glossary, avatars] = await Promise.all([
    getGlobalSettings(),
    getSecretSettings(),
    listChatRules(),
    getGlossaryEntries(),
    getChatAvatarsMap(),
  ]);

  allRules = rules;
  allAvatars = avatars;
  allGlossary = glossary;
  currentQuickLangs = normalizeQuickLangs(settings.quickLangs);
  const initialLocalePref = settings.uiLocale ?? 'en';

  populateQuickLangSelects();
  populateFeedLangSelect(xFeedTargetLangSelect);
  populateFeedLangSelect(threadsFeedTargetLangSelect);
  populateFeedLangSelect(githubFeedTargetLangSelect);
  populateGlossaryScopeSelect();
  populateGlossaryLangSelect();
  syncGlossaryTargetField();

  syncDisplayModeUI(settings.displayMode);
  defaultSourceSelect.value = settings.defaultSourceFilter;
  hoverDelayInput.value = String(settings.hoverDelayMs);
  hoverDelayValue.textContent = `${settings.hoverDelayMs} ms`;
  antiIndoGuardCheck.checked = settings.antiIndoBakuGuard;
  floatingPillCheck.checked = settings.showFloatingPill;
  autoCommentsCheck.checked = settings.autoTranslateComments;
  autoOfferCheck.checked = settings.autoOfferForeignChat;

  siteTelegramCheck.checked = settings.enabledSites?.telegram !== false;
  siteXCheck.checked = settings.enabledSites?.x !== false;
  siteThreadsCheck.checked = settings.enabledSites?.threads !== false;
  siteDiscordCheck.checked = settings.enabledSites?.discord !== false;
  siteWhatsappCheck.checked = settings.enabledSites?.whatsapp !== false;
  siteGithubCheck.checked = settings.enabledSites?.github !== false;
  xFeedAutoModeSelect.value = settings.xFeedAutoMode ?? 'all-foreign';
  xFeedTargetLangSelect.value = settings.xFeedEnabled
    ? normalizeActiveTargetLang(settings.xFeedTargetLang, 'en')
    : 'off';
  threadsFeedAutoModeSelect.value = settings.threadsFeedAutoMode ?? 'all-foreign';
  threadsFeedTargetLangSelect.value = settings.threadsFeedEnabled
    ? normalizeActiveTargetLang(settings.threadsFeedTargetLang, 'en')
    : 'off';
  githubFeedAutoModeSelect.value = settings.githubFeedAutoMode ?? 'all-foreign';
  githubFeedTargetLangSelect.value = settings.githubFeedEnabled
    ? normalizeActiveTargetLang(settings.githubFeedTargetLang, 'en')
    : 'off';

  providerSelect.value = settings.provider;
  aiAssistProviderSelect.value = settings.aiAssistProvider ?? 'gemini';
  baseUrlInput.value = settings.byokBaseUrl;
  modelInput.value = settings.byokModel;
  deeplProCheck.checked = settings.deeplUsePro;
  apiKeyInput.value = secrets.apiKey;

  const effectiveAi = getEffectiveAiProvider();
  selectedPresetId = detectAiPreset(effectiveAi, baseUrlInput.value);
  const isLocalReady =
    effectiveAi === 'openai-compat' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(baseUrlInput.value.trim());
  const isAiConfigured = Boolean(secrets.apiKey.trim()) || isLocalReady;
  aiGuideDetails.open = !isAiConfigured;
  dailyProviderDetails.open = settings.provider !== 'google-free';

  applyUiLocaleAndRender(initialLocalePref);

  const rawHash = window.location.hash.toLowerCase();
  const initialTab = resolveOptionsTabFromHash(rawHash);
  const scrollToId =
    rawHash === '#sec-changelog' || rawHash === '#changelog' ? 'sec-changelog-panel' : undefined;
  setActiveTab(initialTab, { scrollToId });
}

sidebarUiLocaleSelect.addEventListener('change', () => {
  void handleUiLocaleChange(sidebarUiLocaleSelect.value);
});

uiLocaleSelect.addEventListener('change', () => {
  void handleUiLocaleChange(uiLocaleSelect.value);
});

quickLang1Select.addEventListener('change', () => {
  void handleQuickLangChange(0);
});

quickLang2Select.addEventListener('change', () => {
  void handleQuickLangChange(1);
});

searchInput.addEventListener('input', () => {
  channelVisibleLimit = PAGE_SIZE;
  renderChannels();
});

for (const radio of modeRadios) {
  radio.addEventListener('change', async () => {
    if (!radio.checked) return;
    const mode = radio.value as DisplayMode;
    syncDisplayModeUI(mode);
    await saveGlobalSettings({ displayMode: mode });
    notify(t('gen_toast_display'));
  });
}

defaultSourceSelect.addEventListener('change', async () => {
  await saveGlobalSettings({ defaultSourceFilter: defaultSourceSelect.value as SourceFilter });
  notify(t('gen_toast_source'));
});

hoverDelayInput.addEventListener('input', () => {
  hoverDelayValue.textContent = `${hoverDelayInput.value} ms`;
});

hoverDelayInput.addEventListener('change', async () => {
  await saveGlobalSettings({ hoverDelayMs: Number(hoverDelayInput.value) });
  notify(t('gen_toast_hover'));
});

antiIndoGuardCheck.addEventListener('change', async () => {
  await saveGlobalSettings({ antiIndoBakuGuard: antiIndoGuardCheck.checked });
  notify(t('gen_toast_guard'));
});

floatingPillCheck.addEventListener('change', async () => {
  await saveGlobalSettings({ showFloatingPill: floatingPillCheck.checked });
  notify(t('gen_toast_pill'));
});

autoCommentsCheck.addEventListener('change', async () => {
  await saveGlobalSettings({ autoTranslateComments: autoCommentsCheck.checked });
  notify(t('gen_toast_comments'));
});

autoOfferCheck.addEventListener('change', async () => {
  await saveGlobalSettings({ autoOfferForeignChat: autoOfferCheck.checked });
  notify(t('gen_toast_offer'));
});

glossaryModeSelect.addEventListener('change', syncGlossaryTargetField);

glossaryForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  glossaryErrorEl.hidden = true;
  const source = normalizeGlossarySource(glossarySourceInput.value);
  const mode = glossaryModeSelect.value === 'protect' ? 'protect' : 'replace';
  const target = glossaryTargetInput.value.trim();

  if (!source) {
    glossaryErrorEl.textContent = t('glo_err_source');
    glossaryErrorEl.hidden = false;
    glossarySourceInput.focus();
    return;
  }
  if (mode === 'replace' && !target) {
    glossaryErrorEl.textContent = t('glo_err_target');
    glossaryErrorEl.hidden = false;
    glossaryTargetInput.focus();
    return;
  }

  const targetLangRaw = glossaryLangSelect.value;
  const targetLang: 'all' | ActiveTargetLang = isActiveTargetLang(targetLangRaw) ? targetLangRaw : 'all';

  allGlossary = await upsertGlossaryEntry({
    source,
    target: mode === 'protect' ? '' : target,
    mode,
    scope: glossaryScopeSelect.value || 'global',
    targetLang,
    enabled: true,
  });
  glossarySourceInput.value = '';
  glossaryTargetInput.value = '';
  renderGlossary();
  notify(t('glo_toast_added', { source }));
});

exportConfigBtn.addEventListener('click', async () => {
  const [settings, rules, glossary] = await Promise.all([
    getGlobalSettings(),
    listChatRules(),
    getGlossaryEntries(),
  ]);
  const payload = buildBackupPayload(settings, rules, glossary);
  const json = JSON.stringify(payload, null, 2) + '\n';
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chatgloss-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  notify(t('data_toast_exported'));
});

importConfigBtn.addEventListener('click', () => {
  importErrorEl.hidden = true;
  importFileInput.value = '';
  importFileInput.click();
});

importFileInput.addEventListener('change', async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  importErrorEl.hidden = true;
  importPreviewEl.hidden = true;
  pendingBackup = null;

  try {
    const text = await file.text();
    const res = parseAndValidateBackup(text);
    if (!res.ok) {
      importErrorEl.textContent = res.error;
      importErrorEl.hidden = false;
      return;
    }

    pendingBackup = res.data;
    const skippedNote =
      res.summary.skippedInvalid > 0
        ? t('data_import_skipped', { count: res.summary.skippedInvalid })
        : '';
    importSummaryEl.textContent = t('data_import_summary', {
      rules: res.summary.rulesCount,
      glossary: res.summary.glossaryCount,
      skipped: skippedNote,
    });
    importPreviewEl.hidden = false;
  } catch {
    importErrorEl.textContent = t('data_toast_read_err');
    importErrorEl.hidden = false;
  }
});

importCancelBtn.addEventListener('click', () => {
  pendingBackup = null;
  importPreviewEl.hidden = true;
  importErrorEl.hidden = true;
});

async function applyPendingImport(mode: 'merge' | 'replace'): Promise<void> {
  if (!pendingBackup) return;
  const backup = pendingBackup;
  pendingBackup = null;
  importPreviewEl.hidden = true;

  if (Object.keys(backup.globalSettings).length > 0) {
    await saveGlobalSettings(backup.globalSettings);
  }

  if (mode === 'replace') {
    await replaceAllChatRules(backup.chatRules);
    await saveGlossaryEntries(backup.glossary);
  } else {
    await mergeChatRules(backup.chatRules);
    const currentGlossary = await getGlossaryEntries();
    const mergedByKey = new Map<string, GlossaryEntry>();
    for (const item of currentGlossary) {
      mergedByKey.set(`${item.scope.toLowerCase()}|${normalizeGlossarySource(item.source).toLowerCase()}`, item);
    }
    for (const item of backup.glossary) {
      mergedByKey.set(`${item.scope.toLowerCase()}|${normalizeGlossarySource(item.source).toLowerCase()}`, item);
    }
    await saveGlossaryEntries(Array.from(mergedByKey.values()));
  }

  await bumpCacheEpoch();
  await init();
  notify(t(mode === 'replace' ? 'data_toast_replaced' : 'data_toast_merged'));
}

importMergeBtn.addEventListener('click', () => {
  void applyPendingImport('merge');
});

importReplaceBtn.addEventListener('click', () => {
  void applyPendingImport('replace');
});

async function saveSiteSwitches(): Promise<void> {
  await saveGlobalSettings({
    enabledSites: {
      telegram: siteTelegramCheck.checked,
      x: siteXCheck.checked,
      threads: siteThreadsCheck.checked,
      discord: siteDiscordCheck.checked,
      whatsapp: siteWhatsappCheck.checked,
      github: siteGithubCheck.checked,
    },
  });
  notify(t('gen_toast_sites'));
}

siteTelegramCheck.addEventListener('change', () => void saveSiteSwitches());
siteXCheck.addEventListener('change', () => void saveSiteSwitches());
siteThreadsCheck.addEventListener('change', () => void saveSiteSwitches());
siteDiscordCheck.addEventListener('change', () => void saveSiteSwitches());
siteWhatsappCheck.addEventListener('change', () => void saveSiteSwitches());
siteGithubCheck.addEventListener('change', () => void saveSiteSwitches());

xFeedAutoModeSelect.addEventListener('change', async () => {
  await saveGlobalSettings({
    xFeedAutoMode: xFeedAutoModeSelect.value as XFeedAutoMode,
    xFeedAutoModeUserSet: true,
  });
  notify(t('gen_toast_x_mode'));
});

xFeedTargetLangSelect.addEventListener('change', async () => {
  const val = normalizeTargetLang(xFeedTargetLangSelect.value) ?? 'off';
  await saveGlobalSettings(
    val === 'off' ? { xFeedEnabled: false } : { xFeedEnabled: true, xFeedTargetLang: val },
  );
  notify(t('gen_toast_x_lang'));
});

threadsFeedAutoModeSelect.addEventListener('change', async () => {
  await saveGlobalSettings({
    threadsFeedAutoMode: threadsFeedAutoModeSelect.value as XFeedAutoMode,
  });
  notify(t('gen_toast_threads_mode'));
});

threadsFeedTargetLangSelect.addEventListener('change', async () => {
  const val = normalizeTargetLang(threadsFeedTargetLangSelect.value) ?? 'off';
  await saveGlobalSettings(
    val === 'off'
      ? { threadsFeedEnabled: false }
      : { threadsFeedEnabled: true, threadsFeedTargetLang: val },
  );
  notify(t('gen_toast_threads_lang'));
});

githubFeedAutoModeSelect.addEventListener('change', async () => {
  await saveGlobalSettings({
    githubFeedAutoMode: githubFeedAutoModeSelect.value as XFeedAutoMode,
    githubFeedAutoModeUserSet: true,
  });
  notify(t('gen_toast_github_mode'));
});

githubFeedTargetLangSelect.addEventListener('change', async () => {
  const val = normalizeTargetLang(githubFeedTargetLangSelect.value) ?? 'off';
  await saveGlobalSettings(
    val === 'off'
      ? { githubFeedEnabled: false }
      : { githubFeedEnabled: true, githubFeedTargetLang: val },
  );
  notify(t('gen_toast_github_lang'));
});

providerSelect.addEventListener('change', () => {
  updateProviderFieldVisibility(providerSelect.value as ProviderId, { allowModelReplace: true });
});

aiAssistProviderSelect.addEventListener('change', () => {
  updateProviderFieldVisibility(providerSelect.value as ProviderId, { allowModelReplace: true });
});

baseUrlInput.addEventListener('input', () => {
  const effectiveAi = getEffectiveAiProvider();
  const matched = detectAiPreset(effectiveAi, baseUrlInput.value);
  if (matched !== selectedPresetId) {
    selectedPresetId = matched;
    renderPresetGuide(selectedPresetId);
  }
  updateAiStatusOverview();
});

modelInput.addEventListener('input', updateAiStatusOverview);
apiKeyInput.addEventListener('input', updateAiStatusOverview);

toggleApiKeyBtn.addEventListener('click', () => {
  const nextVisible = apiKeyInput.type === 'password';
  apiKeyInput.type = nextVisible ? 'text' : 'password';
  toggleApiKeyBtn.setAttribute('aria-pressed', nextVisible ? 'true' : 'false');
  toggleApiKeyBtn.setAttribute('aria-label', t(nextVisible ? 'ai_key_hide_aria' : 'ai_key_show_aria'));
  eyeIconOpen.setAttribute('hidden', '');
  eyeIconClosed.setAttribute('hidden', '');
  if (nextVisible) {
    eyeIconOpen.setAttribute('hidden', '');
    eyeIconClosed.removeAttribute('hidden');
  } else {
    eyeIconClosed.setAttribute('hidden', '');
    eyeIconOpen.removeAttribute('hidden');
  }
});

providerForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  await persistProviderSettings();
});

testAiBtn.addEventListener('click', async () => {
  testAiBtn.disabled = true;
  testProviderBtn.disabled = true;
  testAiBtn.setAttribute('data-loading', 'true');
  testResultBox.hidden = false;
  testBadgeEl.hidden = true;
  testBulletsEl.hidden = true;
  testBulletsEl.replaceChildren();
  testOrigLabelEl.dir = 'rtl';
  testOrigLabelEl.textContent = AI_TEST_SAMPLE;
  testOutputEl.className = 'test-out';
  testOutputEl.textContent = t('ai_test_status_calling_ai');

  try {
    const saved = await persistProviderSettings({ silent: true, forceAiOrigin: true });
    if (!saved) {
      testBadgeEl.hidden = false;
      testBadgeEl.textContent = t('ai_test_badge_perm_denied');
      testBadgeEl.setAttribute('data-status', 'error');
      testOutputEl.className = 'test-out error';
      testOutputEl.textContent = t('ai_test_err_perm_ai');
      return;
    }

    const res = await getBrowserApi().sendMessage<AiAssistResponseMessage>({
      type: 'AI_ASSIST_REQUEST',
      mode: 'explain',
      text: AI_TEST_SAMPLE,
      targetLang: currentQuickLangs[0],
    } satisfies AiAssistRequestMessage);

    if (res && res.ok) {
      testBadgeEl.hidden = false;
      testBadgeEl.textContent = t('ai_test_badge_ok_provider', { provider: res.provider });
      testBadgeEl.setAttribute('data-status', 'ok');
      testOutputEl.textContent = res.text;
      if (res.bullets && res.bullets.length > 0) {
        testBulletsEl.hidden = false;
        for (const bullet of res.bullets) {
          const li = document.createElement('li');
          li.textContent = bullet;
          testBulletsEl.appendChild(li);
        }
      }
      notify(t('ai_toast_test_ok'));
    } else {
      testBadgeEl.hidden = false;
      testBadgeEl.textContent = t('ai_test_badge_failed');
      testBadgeEl.setAttribute('data-status', 'error');
      testOutputEl.className = 'test-out error';
      testOutputEl.textContent = formatFriendlyAiError(res?.code, res?.error ?? '', selectedPresetId);
    }
  } catch (err) {
    testBadgeEl.hidden = false;
    testBadgeEl.textContent = t('ai_test_badge_failed');
    testBadgeEl.setAttribute('data-status', 'error');
    testOutputEl.className = 'test-out error';
    testOutputEl.textContent = formatFriendlyAiError(
      'NETWORK',
      (err as Error)?.message || '',
      selectedPresetId,
    );
  } finally {
    testAiBtn.disabled = false;
    testProviderBtn.disabled = false;
    testAiBtn.setAttribute('data-loading', 'false');
  }
});

testProviderBtn.addEventListener('click', async () => {
  testProviderBtn.disabled = true;
  testAiBtn.disabled = true;
  testProviderBtn.setAttribute('data-loading', 'true');
  testResultBox.hidden = false;
  testBadgeEl.hidden = true;
  testBulletsEl.hidden = true;
  testBulletsEl.replaceChildren();
  testOrigLabelEl.dir = 'rtl';
  testOrigLabelEl.textContent = SCROLL_TEST_SAMPLE;
  testOutputEl.className = 'test-out';
  testOutputEl.textContent = t('ai_test_status_calling_scroll');

  try {
    const saved = await persistProviderSettings({ silent: true });
    if (!saved) {
      testBadgeEl.hidden = false;
      testBadgeEl.textContent = t('ai_test_badge_perm_denied');
      testBadgeEl.setAttribute('data-status', 'error');
      testOutputEl.className = 'test-out error';
      testOutputEl.textContent = t('ai_test_err_perm_scroll');
      return;
    }

    const testTarget = currentQuickLangs[0];
    const res = await getBrowserApi().sendMessage<TranslateResponseMessage>({
      type: 'TRANSLATE_REQUEST',
      text: SCROLL_TEST_SAMPLE,
      targetLang: testTarget,
    });

    if (res && res.ok) {
      testBadgeEl.hidden = false;
      testBadgeEl.textContent = t('ai_test_badge_ok');
      testBadgeEl.setAttribute('data-status', 'ok');
      testOutputEl.textContent = `[${res.provider} | ${res.detectedSourceLang.toUpperCase()} \u2192 ${getTargetLangShort(testTarget)}] ${res.translatedText}`;
    } else {
      testBadgeEl.hidden = false;
      testBadgeEl.textContent = t('ai_test_badge_failed');
      testBadgeEl.setAttribute('data-status', 'error');
      testOutputEl.className = 'test-out error';
      testOutputEl.textContent = res?.error || t('ai_test_err_scroll_fail');
    }
  } catch (err) {
    testBadgeEl.hidden = false;
    testBadgeEl.textContent = t('ai_test_badge_failed');
    testBadgeEl.setAttribute('data-status', 'error');
    testOutputEl.className = 'test-out error';
    testOutputEl.textContent = (err as Error)?.message || t('ai_test_err_bg_fail');
  } finally {
    testProviderBtn.disabled = false;
    testAiBtn.disabled = false;
    testProviderBtn.setAttribute('data-loading', 'false');
  }
});

clearCacheBtn.addEventListener('click', () => {
  clearCacheBtn.hidden = true;
  clearCacheConfirmWrap.hidden = false;
  clearCacheConfirmBtn.focus();
});

clearCacheCancelBtn.addEventListener('click', () => {
  clearCacheConfirmWrap.hidden = true;
  clearCacheBtn.hidden = false;
  clearCacheBtn.focus();
});

clearCacheConfirmBtn.addEventListener('click', async () => {
  clearCacheConfirmWrap.hidden = true;
  clearCacheBtn.hidden = false;
  await bumpCacheEpoch();
  const api = getBrowserApi();
  const tabs = await api.queryTelegramTabs();
  for (const tab of tabs) {
    if (typeof tab.id === 'number') {
      void api.sendTabMessage(tab.id, { type: 'CLEAR_CACHE' }).catch(() => {});
    }
  }
  notify(t('data_cache_cleared'));
});

onChatAvatarsChanged(() => {
  void getChatAvatarsMap().then((map) => {
    allAvatars = map;
    renderChannels();
  });
});

void init();
