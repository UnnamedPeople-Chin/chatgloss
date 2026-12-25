import { createAvatarElement, resolveRuleAvatar } from '../shared/avatar-ui';
import { getBrowserApi } from '../shared/browser-api';
import { getAppVersion } from '../shared/changelog';
import { applyDocumentI18n, resolveUiLocale, setActiveUiLocale, t } from '../shared/i18n';
import {
  SUPPORTED_TARGET_LANGUAGES,
  getTargetLangMeta,
  getTargetLangOptionLabel,
  normalizeActiveTargetLang,
  normalizeQuickLangs,
} from '../shared/languages';
import { installThemeTransitionSuppressor, syncSegmentedThumb } from '../shared/motion';
import {
  getChatAvatarsMap,
  getChatRule,
  getGlobalSettings,
  listChatRules,
  saveGlobalSettings,
  setChatRule,
} from '../shared/storage';
import type {
  ActiveChatState,
  ActiveTargetLang,
  SourceFilter,
  TargetLang,
  XFeedAutoMode,
} from '../shared/types';

installThemeTransitionSuppressor();

const globalToggle = document.getElementById('global-enabled') as HTMLInputElement;
const globalLabel = document.getElementById('global-enabled-label') as HTMLSpanElement;
const loadingState = document.getElementById('loading-state') as HTMLElement;
const unsupportedState = document.getElementById('unsupported-state') as HTMLElement;
const noChatState = document.getElementById('no-chat-state') as HTMLElement;
const chatPanel = document.getElementById('chat-panel') as HTMLElement;
const chatAvatarSlot = document.getElementById('chat-avatar-slot') as HTMLElement | null;
const chatTitleEl = document.getElementById('chat-title') as HTMLElement;
const clientBadgeEl = document.getElementById('client-badge') as HTMLElement;
const sourceField = document.getElementById('source-filter-field') as HTMLElement;
const sourceSelect = document.getElementById('chat-source-filter') as HTMLSelectElement;
const xFeedModeField = document.getElementById('x-feed-mode-field') as HTMLElement;
const feedModeLabelEl = document.getElementById('feed-mode-label') as HTMLLabelElement | null;
const xFeedModeSelect = document.getElementById('x-feed-auto-mode') as HTMLSelectElement;
const autoCommentsRow = document.getElementById('auto-comments-row') as HTMLElement;
const autoCommentsCheck = document.getElementById('auto-translate-comments') as HTMLInputElement;
const translatedCountEl = document.getElementById('translated-count') as HTMLElement;
const catchupBtn = document.getElementById('popup-catchup-btn') as HTMLButtonElement | null;
const savedRulesCountEl = document.getElementById('saved-rules-count') as HTMLElement;
const statusMsgEl = document.getElementById('status-msg') as HTMLElement;
const openOptionsBtn = document.getElementById('open-options') as HTMLButtonElement;
const openGuideBtn = document.getElementById('open-guide') as HTMLButtonElement | null;
const versionBadgeBtn = document.getElementById('version-badge') as HTMLButtonElement | null;
const segContainer = document.querySelector<HTMLElement>('.segmented');
const segThumb = document.querySelector<HTMLElement>('.segmented .seg-thumb');
const segButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn'));
const moreLangSelect = document.getElementById('more-lang-select') as HTMLSelectElement | null;

let currentTabId: number | null = null;
let currentChat: ActiveChatState | null = null;
let currentLang: TargetLang = 'off';
let activeQuickLangs: [ActiveTargetLang, ActiveTargetLang] = ['en', 'id'];
let statusTimer: number | null = null;

function formatQuickBtnLabel(code: ActiveTargetLang): string {
  if (code === 'id') return 'Indonesia';
  return getTargetLangMeta(code)?.nativeName ?? code.toUpperCase();
}

function renderQuickLangButtons(activeTarget: TargetLang): void {
  const [q0, q1] = activeQuickLangs;
  const slot1: ActiveTargetLang =
    activeTarget !== 'off' && activeTarget !== q0 && activeTarget !== q1 ? activeTarget : q1;
  const slots: readonly [TargetLang, ActiveTargetLang, ActiveTargetLang] = ['off', q0, slot1];
  const labels: readonly [string, string, string] = [
    t('lang_original'),
    formatQuickBtnLabel(q0),
    formatQuickBtnLabel(slot1),
  ];
  for (let i = 0; i < segButtons.length && i < slots.length; i++) {
    const btn = segButtons[i]!;
    btn.dataset.lang = slots[i];
    btn.textContent = labels[i]!;
  }
}

function populateMoreLangSelect(selected: TargetLang): void {
  if (!moreLangSelect) return;
  moreLangSelect.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = t('popup_more_lang_placeholder');
  moreLangSelect.appendChild(placeholder);

  for (const meta of SUPPORTED_TARGET_LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = meta.code;
    opt.textContent = getTargetLangOptionLabel(meta.code);
    moreLangSelect.appendChild(opt);
  }
  moreLangSelect.value = selected !== 'off' ? selected : '';
}

function showStatus(msg: string): void {
  statusMsgEl.textContent = msg;
  statusMsgEl.setAttribute('data-visible', 'true');
  if (statusTimer !== null) window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    statusMsgEl.setAttribute('data-visible', 'false');
    statusMsgEl.textContent = '';
  }, 2400);
}

function setActiveLangUI(lang: TargetLang, animate = false): void {
  currentLang = lang;
  renderQuickLangButtons(lang);
  if (moreLangSelect) {
    moreLangSelect.value = lang !== 'off' ? lang : '';
  }
  let activeBtn: HTMLButtonElement | null = null;
  for (const btn of segButtons) {
    const active = btn.dataset.lang === lang;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    if (active) activeBtn = btn;
  }
  syncSegmentedThumb(segThumb, activeBtn, animate);
}

async function refreshSavedRulesCount(): Promise<void> {
  const rules = await listChatRules();
  const activeCount = rules.filter((r) => r.targetLang !== 'off').length;
  savedRulesCountEl.textContent = t('popup_saved_rules', { count: activeCount });
}

function showSection(section: 'loading' | 'unsupported' | 'no-chat' | 'chat'): void {
  loadingState.hidden = section !== 'loading';
  unsupportedState.hidden = section !== 'unsupported';
  noChatState.hidden = section !== 'no-chat';
  chatPanel.hidden = section !== 'chat';
}

if (typeof ResizeObserver !== 'undefined' && segContainer) {
  const ro = new ResizeObserver(() => {
    if (!chatPanel.hidden) {
      setActiveLangUI(currentLang, false);
    }
  });
  ro.observe(segContainer);
}

async function init(): Promise<void> {
  if (versionBadgeBtn) {
    versionBadgeBtn.textContent = `v${getAppVersion()}`;
  }
  const api = getBrowserApi();
  const settings = await getGlobalSettings();
  const resolvedLocale = resolveUiLocale(settings.uiLocale);
  setActiveUiLocale(resolvedLocale);
  applyDocumentI18n(document, resolvedLocale);
  activeQuickLangs = normalizeQuickLangs(settings.quickLangs);

  globalToggle.checked = settings.enabled;
  globalLabel.textContent = settings.enabled ? t('popup_status_active') : t('popup_status_inactive');
  autoCommentsCheck.checked = settings.autoTranslateComments;

  await refreshSavedRulesCount();

  const activeTab = await api.queryActiveTab();
  const url = activeTab?.url ?? '';
  const isSupportedSite =
    /^https:\/\/web\.telegram\.org\/(a|k)\b/i.test(url) ||
    /^https:\/\/(www\.)?(x|twitter)\.com\b/i.test(url) ||
    /^https:\/\/(www\.)?threads\.(com|net)\b/i.test(url) ||
    /^https:\/\/(ptb\.|canary\.)?discord\.com\/channels\b/i.test(url) ||
    /^https:\/\/web\.whatsapp\.com\b/i.test(url) ||
    /^https:\/\/(www\.)?github\.com\b/i.test(url);

  if (!isSupportedSite || typeof activeTab?.id !== 'number') {
    showSection('unsupported');
    return;
  }

  currentTabId = activeTab.id;
  try {
    const state = await api.sendTabMessage<ActiveChatState>(activeTab.id, {
      type: 'GET_ACTIVE_CHAT_STATE',
    });

    if (!state || !state.supported) {
      showSection('unsupported');
      return;
    }

    currentChat = state;
    if (!state.chatKey) {
      showSection('no-chat');
      return;
    }

    if (state.quickLangs) {
      activeQuickLangs = normalizeQuickLangs(state.quickLangs);
    }

    chatTitleEl.textContent = state.title;
    chatTitleEl.title = state.title;
    const isFeed =
      state.mode === 'feed' ||
      state.client === 'x-twitter' ||
      state.client === 'threads-web' ||
      state.client === 'github-web';
    const isThreads = state.siteId === 'threads' || state.client === 'threads-web';
    const isGithub = state.siteId === 'github' || state.client === 'github-web';
    const isTelegram =
      state.siteId === 'telegram' ||
      state.client === 'telegram-web-k' ||
      state.client === 'telegram-web-a';

    const clientLabels: Record<ActiveChatState['client'], string> = {
      'telegram-web-k': t('popup_client_web_k'),
      'telegram-web-a': t('popup_client_web_a'),
      'x-twitter': t('popup_client_x'),
      'threads-web': t('popup_client_threads'),
      'discord-web': t('popup_client_discord'),
      'whatsapp-web': t('popup_client_whatsapp'),
      'github-web': t('popup_client_github'),
      unknown: t('popup_client_chat'),
    };
    const baseClient = clientLabels[state.client] ?? t('popup_client_chat');
    clientBadgeEl.textContent = state.isCommentSection
      ? t('popup_client_comments_suffix', { base: baseClient })
      : baseClient;
    translatedCountEl.textContent = t(
      isGithub ? 'popup_translated_blocks' : isFeed ? 'popup_translated_posts' : 'popup_translated_msgs',
      { count: state.translatedCount },
    );

    sourceField.hidden = isFeed;
    autoCommentsRow.hidden = !isTelegram;
    xFeedModeField.hidden = !isFeed;
    if (feedModeLabelEl) {
      feedModeLabelEl.textContent = t(
        isGithub
          ? 'popup_feed_mode_github'
          : isThreads
            ? 'popup_feed_mode_threads'
            : 'popup_feed_mode_x',
      );
    }

    if (isFeed) {
      if (chatAvatarSlot) {
        chatAvatarSlot.hidden = true;
        chatAvatarSlot.replaceChildren();
      }
      xFeedModeSelect.value =
        state.xFeedAutoMode ??
        (isGithub
          ? settings.githubFeedAutoMode
          : isThreads
            ? settings.threadsFeedAutoMode
            : settings.xFeedAutoMode) ??
        'all-foreign';
    } else {
      const ruleLookupKey = state.ruleKey ?? state.chatKey;
      const [savedRule, avatarMap, allSavedRules] = await Promise.all([
        getChatRule(ruleLookupKey),
        getChatAvatarsMap(),
        listChatRules(),
      ]);
      sourceSelect.value = savedRule?.sourceFilter ?? 'inherit';
      if (chatAvatarSlot) {
        const avatarUrl = resolveRuleAvatar(
          { chatKey: ruleLookupKey, title: state.title, siteId: state.siteId },
          avatarMap,
          allSavedRules,
        );
        const avatarEl = createAvatarElement({
          title: state.title,
          seedKey: ruleLookupKey,
          dataUrl: avatarUrl,
          size: 'sm',
        });
        chatAvatarSlot.replaceChildren(avatarEl);
        chatAvatarSlot.hidden = false;
      }
    }

    populateMoreLangSelect(state.targetLang);
    showSection('chat');
    setActiveLangUI(state.targetLang, false);
  } catch {
    showSection('unsupported');
    showStatus(t('popup_toast_reload'));
  }
}

async function applyTargetLangChange(lang: TargetLang): Promise<void> {
  if (!currentChat) return;

  if (
    currentChat.mode === 'feed' ||
    currentChat.client === 'x-twitter' ||
    currentChat.client === 'threads-web' ||
    currentChat.client === 'github-web'
  ) {
    setActiveLangUI(lang, true);
    const isGithub = currentChat.siteId === 'github' || currentChat.client === 'github-web';
    const isThreads = currentChat.siteId === 'threads' || currentChat.client === 'threads-web';
    await saveGlobalSettings(
      isGithub
        ? lang === 'off'
          ? { githubFeedEnabled: false }
          : { githubFeedEnabled: true, githubFeedTargetLang: lang }
        : isThreads
          ? lang === 'off'
            ? { threadsFeedEnabled: false }
            : { threadsFeedEnabled: true, threadsFeedTargetLang: lang }
          : lang === 'off'
            ? { xFeedEnabled: false }
            : { xFeedEnabled: true, xFeedTargetLang: lang },
    );
    currentChat.targetLang = lang;
    const label = lang === 'off' ? t('lang_original_off') : getTargetLangOptionLabel(lang);
    showStatus(
      t('popup_toast_feed_updated', {
        site: isGithub
          ? t('popup_client_github')
          : isThreads
            ? t('popup_client_threads')
            : t('popup_client_x'),
        label,
      }),
    );
    return;
  }

  const saveKey = currentChat.ruleKey ?? currentChat.chatKey;
  if (!saveKey) return;

  setActiveLangUI(lang, true);
  const chosenFilter = sourceSelect.value === 'inherit' ? undefined : (sourceSelect.value as SourceFilter);
  const saveTitle = currentChat.isCommentSection
    ? `${currentChat.title} (${t('ch_key_comments')})`
    : currentChat.title;
  await setChatRule(saveKey, {
    siteId: currentChat.siteId,
    title: saveTitle,
    targetLang: lang,
    sourceFilter: chosenFilter,
  });
  currentChat.targetLang = lang;
  await refreshSavedRulesCount();

  const label = lang === 'off' ? t('lang_original') : getTargetLangOptionLabel(lang);
  showStatus(t('popup_toast_rule_saved', { title: saveTitle, label }));
}

globalToggle.addEventListener('change', async () => {
  const enabled = globalToggle.checked;
  globalLabel.textContent = enabled ? t('popup_status_active') : t('popup_status_inactive');
  await saveGlobalSettings({ enabled });
  showStatus(t(enabled ? 'popup_toast_enabled' : 'popup_toast_disabled'));
});

for (const btn of segButtons) {
  btn.addEventListener('click', async () => {
    const lang = btn.dataset.lang as TargetLang | undefined;
    if (!lang) return;
    await applyTargetLangChange(lang);
  });
}

moreLangSelect?.addEventListener('change', async () => {
  const raw = moreLangSelect.value;
  if (!raw) return;
  await applyTargetLangChange(normalizeActiveTargetLang(raw, 'en'));
});

sourceSelect.addEventListener('change', async () => {
  const saveKey = currentChat?.ruleKey ?? currentChat?.chatKey;
  if (!currentChat || !saveKey) return;
  const chosenFilter = sourceSelect.value === 'inherit' ? undefined : (sourceSelect.value as SourceFilter);
  const saveTitle = currentChat.isCommentSection
    ? `${currentChat.title} (${t('ch_key_comments')})`
    : currentChat.title;
  await setChatRule(saveKey, {
    siteId: currentChat.siteId,
    title: saveTitle,
    targetLang: currentChat.targetLang,
    sourceFilter: chosenFilter,
  });
  showStatus(t('popup_toast_source_updated'));
});

xFeedModeSelect.addEventListener('change', async () => {
  const mode = xFeedModeSelect.value as XFeedAutoMode;
  const isGithub = currentChat?.siteId === 'github' || currentChat?.client === 'github-web';
  const isThreads = currentChat?.siteId === 'threads' || currentChat?.client === 'threads-web';
  if (isGithub) {
    await saveGlobalSettings({ githubFeedAutoMode: mode, githubFeedAutoModeUserSet: true });
    showStatus(t('popup_toast_github_mode'));
  } else if (isThreads) {
    await saveGlobalSettings({ threadsFeedAutoMode: mode });
    showStatus(t('popup_toast_threads_mode'));
  } else {
    await saveGlobalSettings({ xFeedAutoMode: mode, xFeedAutoModeUserSet: true });
    showStatus(t('popup_toast_x_mode'));
  }
});

catchupBtn?.addEventListener('click', async () => {
  if (currentTabId === null) return;
  try {
    await apiSendCatchup(currentTabId);
    window.close();
  } catch {
    showStatus(t('popup_toast_catchup_fail'));
  }
});

async function apiSendCatchup(tabId: number): Promise<void> {
  await getBrowserApi().sendTabMessage(tabId, { type: 'RUN_SMART_CATCHUP' });
}

autoCommentsCheck.addEventListener('change', async () => {
  const autoTranslateComments = autoCommentsCheck.checked;
  await saveGlobalSettings({ autoTranslateComments });
  showStatus(t(autoTranslateComments ? 'popup_toast_comments_on' : 'popup_toast_comments_off'));
});

openGuideBtn?.addEventListener('click', () => {
  void getBrowserApi().openOptionsPage('#guide');
});

openOptionsBtn.addEventListener('click', () => {
  void getBrowserApi().openOptionsPage();
});

versionBadgeBtn?.addEventListener('click', () => {
  void getBrowserApi().openOptionsPage('#sec-changelog');
});

void init();
