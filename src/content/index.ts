import { getBrowserApi, isExtensionContextInvalidatedError } from '../shared/browser-api';
import { computeGlossarySignature, resolveActiveGlossary } from '../shared/glossary';
import { hashText } from '../shared/hash';
import { resolveUiLocale, setActiveUiLocale, t } from '../shared/i18n';
import { normalizeActiveTargetLang, normalizeQuickLangs } from '../shared/languages';
import {
  clearSitePillLayout,
  dismissAutoOffer,
  getCacheEpoch,
  getChatRulesMap,
  getDiscussionLinksMap,
  getDismissedAutoOffers,
  getGlobalSettings,
  getGlossaryEntries,
  getPeerAliasesMap,
  getSitePillLayout,
  onExtensionSettingsChanged,
  onPillLayoutChanged,
  saveChatAvatarsBatch,
  saveDiscussionParentLink,
  saveGlobalSettings,
  savePeerAlias,
  saveSitePillLayout,
  setChatRule,
  type ChatRuleMap,
} from '../shared/storage';
import {
  DEFAULT_GLOBAL_SETTINGS,
  type ActiveChatState,
  type ActiveTargetLang,
  type AiAssistResponseMessage,
  type ChatRule,
  type GlobalSettings,
  type GlossaryEntry,
  type RuntimeMessage,
  type SitePillLayout,
  type SourceFilter,
  type TargetLang,
  type TranslateRequestMessage,
  type TranslateResponseMessage,
} from '../shared/types';
import {
  cloneSanitizedOriginal,
  extractCleanMessageText,
  normalizeTitleForMatch,
  resolveSiteAdapter,
  type ExtractedMessage,
  type FeedSiteAdapter,
  type SidebarChatRow,
  type SiteAdapter,
} from './adapters';
import { applyAiTextToRecord, ContentAiBridge } from './ai-helper';
import { captureAvatarDataUrlAsync } from './adapters/avatar';
import { makeCacheKey, packSegments, TranslationCache, unpackSegments } from './cache';
import { CatchupPanel } from './catchup-panel';
import { FloatingChatPill } from './chat-pill';
import {
  analyzeForeignScriptRatio,
  detectDominantOutputLangFromTexts,
  hasNonLatinScript,
  isLikelyIndonesianLatin,
  shouldApplyTranslation,
  shouldTranslateText,
} from './filter';
import { OriginalHoverPopover } from './hover-popover';
import {
  ComposeTextObserver,
  InputTranslatorOverlay,
  isComposeOverlaySessionStale,
  normalizeInputTargetCode,
  readComposeText,
  writeComposeTextSafely,
} from './input-translator';
import {
  clearOwnedStateOnly,
  isCompactSurface,
  isOwnTextMutation,
  isRecordIntact,
  renderErrorState,
  renderLoadingState,
  renderTranslatedState,
  restoreAllMessages,
  restoreMessage,
  type TranslatedRecord,
} from './replacer';
import {
  applyTranslatedSegmentValue,
  collectTranslatableSegments,
  decodeSegmentsPartially,
  decodeTranslatedSegments,
  encodeSegmentsForTranslation,
  fillFromFlatTranslation,
  joinTranslatedSegments,
  segmentsCacheText,
  type TextSegment,
} from './segments';
import { XFeedController } from './x-feed';

const SCAN_LEADING_MS = 16;
const SCAN_THROTTLE_MS = 50;
const SIDEBAR_SCAN_THROTTLE_MS = 60;
const CHROME_SCAN_THROTTLE_MS = 60;

const GENERIC_CHAT_TITLES = new Set([
  'chat telegram',
  'telegram',
  'saved messages',
  'pesan tersimpan',
  'belum ada chat dibuka',
]);

function normalizeTitleCore(raw: string): string {
  return raw
    .replace(/\u200b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const COMPLETION_DELAYS_MS = [10_000, 45_000];

export class TeleGlossController {
  private settings: GlobalSettings = { ...DEFAULT_GLOBAL_SETTINGS };
  private rules: ChatRuleMap = {};
  private glossaryEntries: GlossaryEntry[] = [];
  private glossarySig = '';
  private dismissedAutoOffers: Record<string, number> = {};
  private discussionLinks: Record<string, string> = {};
  private peerAliases: Record<string, string> = {};
  private readonly cache = new TranslationCache();
  private readonly aiBridge = new ContentAiBridge();
  private readonly popover: OriginalHoverPopover;
  private readonly pill: FloatingChatPill;
  private readonly catchupPanel: CatchupPanel;
  private readonly inputOverlay: InputTranslatorOverlay;

  private activeChatKey: string | null = null;
  private activeChatTitle = '';
  private inCommentSection = false;
  private chatPanelOpen = false;
  private lastChannelKey: string | null = null;
  private previousChannelKey: string | null = null;
  private lastSettledPeerId: string | null = null;
  private activeAutoOffer: { chatKey: string; label: string } | null = null;
  private sessionNonce = 0;
  private sidebarNonce = 0;
  private destroyed = false;
  private contextInvalidated = false;
  private catchupNonce = 0;
  private catchupLang: ActiveTargetLang = 'en';
  private catchupSnapshot: {
    key: string;
    texts: string[];
    title: string;
    results: Partial<Record<ActiveTargetLang, AiAssistResponseMessage>>;
  } | null = null;

  private readonly lastDetectedLangByChat = new Map<string, string>();
  private readonly inputTargetLangByChat = new Map<string, string>();
  private lastInputSession: {
    inputEl: HTMLElement;
    originalDraft: string;
    translatedDraft: string;
    targetLang: string;
  } | null = null;
  private inputOverlayStatus: 'idle' | 'loading' | 'done' | 'error' = 'idle';
  private inputErrorMessage: string | undefined;
  private currentInputTargetLang = 'en';
  private inputComposeFocused = false;
  private isWritingCompose = false;
  private lastComposeTriggerAt = 0;
  private inputFocusOutTimer: number | null = null;
  private inputKeyRefreshTimer: number | null = null;
  private readonly composeObserver = new ComposeTextObserver(() => {
    if (!this.isWritingCompose && !this.destroyed) {
      this.refreshInputOverlay();
    }
  });

  private observedListEl: HTMLElement | null = null;
  private observedChatsContainer: HTMLElement | null = null;
  private observedSidebarEl: HTMLElement | null = null;
  private listObserver: MutationObserver | null = null;
  private chatsContainerObserver: MutationObserver | null = null;
  private sidebarObserver: MutationObserver | null = null;
  private rootObserver: MutationObserver | null = null;
  private themeObserver: MutationObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private scanTimer: number | null = null;
  private lastScanAt = 0;
  private sidebarScanTimer: number | null = null;
  private chromeScanTimer: number | null = null;
  private switchSettleTimer: number | null = null;
  private switchRecheckTimer: number | null = null;
  private unsubStorage: (() => void) | null = null;
  private unsubPillLayout: (() => void) | null = null;
  private pillLayout: SitePillLayout | null = null;
  private settingsChain: Promise<void> = Promise.resolve();

  private activeHeaderTitleEl: HTMLElement | null = null;
  private activePinnedEl: HTMLElement | null = null;
  private lastHref = '';
  private readonly capturedAvatarKeys = new Set<string>();
  private pendingAvatarBatch: Record<string, string> = {};
  private avatarFlushTimer: number | null = null;

  private readonly recordsByContainer = new WeakMap<HTMLElement, TranslatedRecord>();
  private readonly inFlightByContainer = new WeakMap<HTMLElement, string>();
  private readonly observedBubbles = new WeakSet<HTMLElement>();
  private readonly completionTries = new WeakMap<HTMLElement, { hash: string; count: number }>();
  private readonly completionDue = new WeakSet<HTMLElement>();
  private translatedCount = 0;
  private activeTranslations = 0;

  private readonly boundRouteCheck = (): void => {
    this.checkChatSwitch();
  };

  private readonly boundResize = (): void => {
    this.syncPill();
    if (this.catchupPanel.isOpen()) {
      this.catchupPanel.reposition(this.pill.getAnchorForCatchup());
    }
    this.refreshInputOverlay();
  };

  private readonly boundFocusIn = (ev: FocusEvent): void => {
    const composeEl = this.adapter.getComposeInputElement?.() ?? null;
    if (!composeEl) return;
    const target = ev.target as Node | null;
    if (target === composeEl || (target && composeEl.contains(target))) {
      if (this.inputFocusOutTimer !== null) {
        window.clearTimeout(this.inputFocusOutTimer);
        this.inputFocusOutTimer = null;
      }
      this.inputComposeFocused = true;
      this.refreshInputOverlay();
    }
  };

  private readonly boundFocusOut = (): void => {
    if (this.isWritingCompose) return;
    if (this.inputFocusOutTimer !== null) {
      window.clearTimeout(this.inputFocusOutTimer);
    }
    this.inputFocusOutTimer = window.setTimeout(() => {
      this.inputFocusOutTimer = null;
      if (this.isWritingCompose) return;
      const composeEl = this.adapter.getComposeInputElement?.() ?? null;
      const activeEl = document.activeElement;
      const inCompose = Boolean(
        composeEl && (activeEl === composeEl || (activeEl && composeEl.contains(activeEl))),
      );
      const inOverlay = this.inputOverlay.containsNode(activeEl);
      if (!inCompose && !inOverlay) {
        this.inputComposeFocused = false;
        this.refreshInputOverlay();
      }
    }, 60);
  };

  private readonly boundInputChange = (ev: Event): void => {
    if (this.isWritingCompose) return;
    const composeEl = this.adapter.getComposeInputElement?.() ?? null;
    if (!composeEl) return;
    const target = ev.target as Node | null;
    if (target !== composeEl && !(target && composeEl.contains(target))) return;

    this.inputComposeFocused = true;
    if (this.lastInputSession) {
      const currentText = readComposeText(composeEl);
      if (
        this.lastInputSession.inputEl !== composeEl ||
        currentText !== this.lastInputSession.translatedDraft
      ) {
        this.lastInputSession = null;
        this.inputOverlayStatus = 'idle';
        this.inputErrorMessage = undefined;
      }
    } else if (this.inputOverlayStatus === 'error') {
      this.inputOverlayStatus = 'idle';
      this.inputErrorMessage = undefined;
    }
    this.refreshInputOverlay();
  };

  private readonly boundKeyDown = (ev: KeyboardEvent): void => {
    if (
      ev.altKey &&
      ev.shiftKey &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      ev.key.toLowerCase() === 't'
    ) {
      const composeEl = this.adapter.getComposeInputElement?.() ?? null;
      const draft = composeEl ? readComposeText(composeEl) : '';
      if (!composeEl || !draft || !this.isSiteEnabled()) return;
      ev.preventDefault();
      ev.stopPropagation();
      const now = Date.now();
      if (now - this.lastComposeTriggerAt < 250) return;
      this.lastComposeTriggerAt = now;
      void this.translateActiveInputBox();
      return;
    }

    if (ev.key === 'Escape' && this.inputOverlay.isMenuOpen()) {
      ev.preventDefault();
      this.inputOverlay.closeMenu();
      return;
    }

    if (
      ev.key === 'Escape' &&
      this.inputOverlayStatus !== 'idle' &&
      this.inputOverlayStatus !== 'done'
    ) {
      this.inputOverlayStatus = 'idle';
      this.inputErrorMessage = undefined;
      this.refreshInputOverlay();
      return;
    }

    const k = ev.key.toLowerCase();
    if (
      !this.isWritingCompose &&
      (ev.key === 'Enter' ||
        ev.key === 'Backspace' ||
        ev.key === 'Delete' ||
        ((ev.ctrlKey || ev.metaKey) && (k === 'x' || k === 'z')))
    ) {
      if (this.inputKeyRefreshTimer !== null) {
        window.clearTimeout(this.inputKeyRefreshTimer);
      }
      this.inputKeyRefreshTimer = window.setTimeout(() => {
        this.inputKeyRefreshTimer = null;
        if (!this.destroyed && !this.isWritingCompose) {
          this.refreshInputOverlay();
        }
      }, 30);
    }
  };

  constructor(private readonly adapter: SiteAdapter) {
    this.popover = new OriginalHoverPopover({
      getHoverDelayMs: () => this.settings.hoverDelayMs,
      isDarkTheme: () => this.adapter.isDarkTheme(),
      onTogglePeekOriginal: (record) => this.togglePeekOriginal(record),
      onAiAssist: (record, mode) => this.runAiAssistForRecord(record, mode),
      onApplyAiTranslation: (record, nextText) => this.applyAiTranslationToRecord(record, nextText),
      onOpenAiSettings: () => this.aiBridge.openAiSettings(),
    });

    this.pill = new FloatingChatPill(
      (lang) => {
        void this.updateActiveChatLanguage(lang);
      },
      () => {
        void this.dismissCurrentAutoOffer();
      },
      () => {
        void this.runSmartCatchup();
      },
      (nextLayout) => {
        this.pillLayout = nextLayout;
        if (this.catchupPanel.isOpen()) {
          this.catchupPanel.reposition(this.pill.getAnchorForCatchup());
        }
        if (nextLayout) {
          void saveSitePillLayout(this.adapter.siteId, nextLayout);
        } else {
          void clearSitePillLayout(this.adapter.siteId);
        }
      },
    );

    this.catchupPanel = new CatchupPanel({
      onRefresh: () => {
        void this.runSmartCatchup({ lang: this.catchupLang, forceRefresh: true });
      },
      onChangeLang: (lang) => {
        void this.runSmartCatchup({ lang });
      },
      onClose: () => {
        this.catchupNonce++;
        this.catchupPanel.update({ open: false, dark: this.adapter.isDarkTheme() });
      },
      onOpenSettings: () => this.aiBridge.openAiSettings(),
    });

    this.inputOverlay = new InputTranslatorOverlay({
      onTranslate: (targetLang) => {
        const now = Date.now();
        this.lastComposeTriggerAt = now;
        void this.translateActiveInputBox(targetLang);
      },
      onChangeTargetLang: (targetLang) => {
        const ruleKey = this.getActiveRuleKey() ?? this.activeChatKey;
        const norm = normalizeInputTargetCode(targetLang);
        if (ruleKey) {
          this.inputTargetLangByChat.set(ruleKey, norm);
        }
        this.currentInputTargetLang = norm;
        if (this.inputOverlayStatus === 'done' && this.lastInputSession) {
          void this.translateActiveInputBox(norm);
        } else {
          this.refreshInputOverlay();
        }
      },
      onUndo: () => {
        void this.undoInputTranslation();
      },
      onDismiss: () => {
        this.lastInputSession = null;
        this.inputOverlayStatus = 'idle';
        this.inputErrorMessage = undefined;
        this.inputComposeFocused = false;
        this.refreshInputOverlay();
      },
    });
  }

  async start(): Promise<void> {
    this.destroyed = false;
    this.contextInvalidated = false;
    this.lastHref = window.location.href;
    await this.reloadSettings();
    this.registerRuntimeMessages();
    this.syncSurfaceThemeAttr();

    this.unsubStorage = onExtensionSettingsChanged(() => {
      this.settingsChain = this.settingsChain.then(() => this.handleSettingsChanged());
    });
    this.unsubPillLayout = onPillLayoutChanged(() => {
      void getSitePillLayout(this.adapter.siteId).then((next) => {
        if (this.destroyed) return;
        this.pillLayout = next;
        this.syncPill();
        if (this.catchupPanel.isOpen()) {
          this.catchupPanel.reposition(this.pill.getAnchorForCatchup());
        }
      });
    });

    window.addEventListener('hashchange', this.boundRouteCheck);
    window.addEventListener('popstate', this.boundRouteCheck);
    window.addEventListener('resize', this.boundResize);
    document.addEventListener('focusin', this.boundFocusIn, true);
    document.addEventListener('focusout', this.boundFocusOut, true);
    document.addEventListener('input', this.boundInputChange, true);
    window.addEventListener('keydown', this.boundKeyDown, true);

    this.themeObserver = new MutationObserver(() => {
      this.syncSurfaceThemeAttr();
      this.syncPill();
      this.refreshInputOverlay();
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    // Root observer tracks SPA panel mounts, URL navigation, plus Media Viewer / Profile Bio visibility changes.
    this.rootObserver = new MutationObserver((mutations) => {
      let structuralChange = false;
      let mediaOrProfileChange = false;

      if (window.location.href !== this.lastHref) {
        this.lastHref = window.location.href;
        structuralChange = true;
      }

      for (const m of mutations) {
        if (m.type === 'attributes') {
          const el = m.target instanceof Element ? m.target : null;
          if (
            el &&
            el.getAttribute('data-tgtr-owned') !== 'true' &&
            el.matches(
              '.media-viewer-whole, .media-viewer-caption, #MediaViewer, .MediaViewer, #column-right, .sidebar-right, #RightColumn, .RightColumn',
            )
          ) {
            mediaOrProfileChange = true;
          }
          continue;
        }
        if (m.type === 'childList') {
          const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
          if (targetEl?.closest('[data-tgtr-owned="true"]')) continue;
          const allOwned =
            Array.from(m.addedNodes).every((n) => n instanceof Element && n.getAttribute('data-tgtr-owned') === 'true') &&
            Array.from(m.removedNodes).every((n) => n instanceof Element && n.getAttribute('data-tgtr-owned') === 'true');
          if (allOwned) continue;
          structuralChange = true;

          if (
            targetEl?.closest(
              '.media-viewer-whole, .media-viewer-caption, #MediaViewer, .MediaViewer, #column-right, .sidebar-right, #RightColumn, .RightColumn',
            ) ||
            Array.from(m.addedNodes).some(
              (n) =>
                n instanceof Element &&
                (n.matches(
                  '.media-viewer-whole, .media-viewer-caption, #MediaViewer, .MediaViewer, #column-right, .sidebar-right, #RightColumn, .RightColumn',
                ) ||
                  Boolean(
                    n.querySelector(
                      '.media-viewer-whole, .media-viewer-caption, #MediaViewer, .MediaViewer, #column-right, .sidebar-right, #RightColumn, .RightColumn',
                    ),
                  )),
            )
          ) {
            mediaOrProfileChange = true;
          }
        }
      }

      if (structuralChange) {
        this.ensureChatsContainerObserved();
        this.ensureSidebarObserved();
        this.checkChatSwitch();
        this.ensureMessageListObserved();
        if (!this.isWritingCompose && (this.inputComposeFocused || this.inputOverlayStatus !== 'idle')) {
          this.refreshInputOverlay();
        }
      }
      if (mediaOrProfileChange) {
        this.scheduleChromeScan();
        this.syncPill();
      }
    });
    this.rootObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
    });

    this.ensureChatsContainerObserved();
    this.ensureSidebarObserved();
    this.checkChatSwitch();
    this.ensureMessageListObserved();
  }

  private async reloadSettings(): Promise<void> {
    const [settings, rules, glossary, dismissedOffers, epoch, links, aliases, pillLayout] = await Promise.all([
      getGlobalSettings(),
      getChatRulesMap(),
      getGlossaryEntries(),
      getDismissedAutoOffers(),
      getCacheEpoch(),
      getDiscussionLinksMap(),
      getPeerAliasesMap(),
      getSitePillLayout(this.adapter.siteId),
    ]);
    this.settings = settings;
    setActiveUiLocale(resolveUiLocale(settings.uiLocale));
    this.rules = rules;
    this.glossaryEntries = glossary;
    this.glossarySig = computeGlossarySignature(glossary);
    this.dismissedAutoOffers = dismissedOffers;
    this.discussionLinks = links;
    this.peerAliases = aliases;
    this.cache.setEpoch(epoch);
    this.pillLayout = pillLayout;
  }

  private restoreActiveChatSurface(): void {
    if (this.observedListEl) {
      restoreAllMessages(this.observedListEl);
    }
    if (this.activeHeaderTitleEl?.isConnected) {
      restoreMessage(this.activeHeaderTitleEl);
      this.recordsByContainer.delete(this.activeHeaderTitleEl);
    }
    if (this.activePinnedEl?.isConnected) {
      restoreMessage(this.activePinnedEl);
      this.recordsByContainer.delete(this.activePinnedEl);
    }
    this.activeHeaderTitleEl = null;
    this.activePinnedEl = null;

    const extraMultiSiteRoot =
      this.adapter.siteId === 'whatsapp' || this.adapter.siteId === 'discord'
        ? ', #main, main'
        : '';
    const centerRoots = document.querySelectorAll(
      `#column-center, #MiddleColumn, .MiddleHeader, #column-right, .sidebar-right, #RightColumn, .RightColumn, .media-viewer-whole, #MediaViewer, .MediaViewer${extraMultiSiteRoot}`,
    );
    for (const root of centerRoots) {
      restoreAllMessages(root);
    }
  }

  private async handleSettingsChanged(): Promise<void> {
    const prevMode = this.settings.displayMode;
    const prevProvider = this.settings.provider;
    const prevEnabled = this.isSiteEnabled();
    const prevAntiIndo = this.settings.antiIndoBakuGuard;
    const prevAutoComments = this.settings.autoTranslateComments;
    const prevAutoOffer = this.settings.autoOfferForeignChat;
    const prevDefaultFilter = this.settings.defaultSourceFilter;
    const prevGlossarySig = this.glossarySig;
    const prevLang = this.getEffectiveTargetLang();
    const prevFilter = this.getEffectiveSourceFilter();

    await this.reloadSettings();
    const nextEnabled = this.isSiteEnabled();

    const nextLang = this.getEffectiveTargetLang();
    const nextFilter = this.getEffectiveSourceFilter();

    this.sidebarNonce++;
    if (!this.settings.autoOfferForeignChat || nextLang !== 'off') {
      this.activeAutoOffer = null;
    }
    this.syncPill();
    this.refreshInputOverlay();

    if (!nextEnabled) {
      this.sessionNonce++;
      this.activeTranslations = 0;
      this.activeAutoOffer = null;
      this.popover.hideImmediate();
      this.catchupPanel.update({ open: false, dark: this.adapter.isDarkTheme() });
      restoreAllMessages(document);
      this.activeHeaderTitleEl = null;
      this.activePinnedEl = null;
      this.translatedCount = 0;
      this.syncPill();
      this.refreshInputOverlay();
      return;
    }

    const globalTranslationStyleChanged =
      !prevEnabled ||
      prevMode !== this.settings.displayMode ||
      prevProvider !== this.settings.provider ||
      prevAntiIndo !== this.settings.antiIndoBakuGuard ||
      prevDefaultFilter !== this.settings.defaultSourceFilter ||
      prevGlossarySig !== this.glossarySig;

    if (globalTranslationStyleChanged) {
      this.sessionNonce++;
      this.activeTranslations = 0;
      this.popover.hideImmediate();
      restoreAllMessages(document);
      this.activeHeaderTitleEl = null;
      this.activePinnedEl = null;
      this.translatedCount = 0;
      if (nextLang !== 'off') {
        this.scheduleScan(true);
      } else {
        this.evaluateAutoOffer();
      }
      this.syncPill();
      this.scheduleSidebarScan(true);
      return;
    }

    if (nextLang === 'off') {
      this.sessionNonce++;
      this.activeTranslations = 0;
      this.popover.hideImmediate();
      this.restoreActiveChatSurface();
      this.translatedCount = 0;
      this.evaluateAutoOffer();
      this.syncPill();
      this.scheduleSidebarScan(true);
      return;
    }

    if (
      prevAutoComments !== this.settings.autoTranslateComments ||
      prevLang !== nextLang ||
      prevFilter !== nextFilter
    ) {
      this.sessionNonce++;
      this.activeTranslations = 0;
      this.popover.hideImmediate();
      this.restoreActiveChatSurface();
      this.translatedCount = 0;
      this.syncPill();
      this.scheduleScan(true);
    } else if (prevAutoOffer !== this.settings.autoOfferForeignChat) {
      this.evaluateAutoOffer();
    }

    this.scheduleSidebarScan(true);
  }

  private isSiteEnabled(): boolean {
    return this.settings.enabled && this.settings.enabledSites?.[this.adapter.siteId] !== false;
  }

  private isChatPanelOpen(): boolean {
    return this.adapter.hasOpenChatPanel ? this.adapter.hasOpenChatPanel() : true;
  }

  private resolveCanonicalRuleKey(chatKey: string | null): string | null {
    if (!chatKey) return null;
    if (this.rules[chatKey]) return chatKey;
    const alias = this.peerAliases[chatKey];
    if (alias && this.rules[alias]) return alias;
    for (const [peerKey, handleKey] of Object.entries(this.peerAliases)) {
      if (handleKey === chatKey && this.rules[peerKey]) {
        return peerKey;
      }
    }
    return chatKey;
  }

  private recordVerifiedPeerAlias(expectedChatKey: string | null, isInitialLoad = false): void {
    if (!expectedChatKey || this.inCommentSection || expectedChatKey !== this.activeChatKey) return;
    if (!this.isChatPanelOpen() || this.adapter.getActiveChatKey() !== expectedChatKey) return;
    if (!expectedChatKey.startsWith('handle:@')) return;

    const rule = this.rules[expectedChatKey];
    if (!rule) return;

    const peerKey = this.adapter.getActiveChatPeerId?.();
    if (!peerKey || !peerKey.startsWith('peer:')) return;

    if (!isInitialLoad && peerKey === this.lastSettledPeerId && this.peerAliases[peerKey] !== expectedChatKey) {
      return;
    }

    const headerRaw = normalizeTitleForMatch(this.adapter.getActiveChatTitle());
    const ruleRaw = normalizeTitleForMatch(rule.title);
    if (ruleRaw && ruleRaw !== expectedChatKey.toLowerCase() && !GENERIC_CHAT_TITLES.has(ruleRaw)) {
      const headerCore = normalizeTitleCore(headerRaw);
      const ruleCore = normalizeTitleCore(ruleRaw);
      const titleMatches =
        headerRaw === ruleRaw || (ruleCore.length > 0 && headerCore === ruleCore);
      if (!titleMatches) {
        return;
      }
    }

    const existingTarget = this.peerAliases[peerKey];
    if (existingTarget && existingTarget !== expectedChatKey && this.rules[existingTarget]) {
      return;
    }

    this.lastSettledPeerId = peerKey;
    let aliasChanged = this.peerAliases[peerKey] !== expectedChatKey;
    for (const [k, v] of Object.entries(this.peerAliases)) {
      if (k !== peerKey && v === expectedChatKey) {
        delete this.peerAliases[k];
        aliasChanged = true;
      }
    }
    if (aliasChanged) {
      this.peerAliases[peerKey] = expectedChatKey;
      void savePeerAlias(peerKey, expectedChatKey);
      this.scheduleSidebarScan(false);
    }
  }

  private resolveSidebarRowRule(row: SidebarChatRow): ChatRule | null {
    for (const key of row.chatKeys) {
      const direct = this.rules[key];
      if (direct) return direct;
    }
    for (const key of row.chatKeys) {
      const alias = this.peerAliases[key];
      if (alias && this.rules[alias]) {
        return this.rules[alias]!;
      }
    }
    const normTitle = normalizeTitleForMatch(row.originalTitle);
    if (normTitle && !GENERIC_CHAT_TITLES.has(normTitle)) {
      const claimedHandles = new Set(
        Object.entries(this.peerAliases)
          .filter(([peerKey]) => !row.chatKeys.includes(peerKey))
          .map(([, handleKey]) => handleKey),
      );
      const titleMatch = Object.values(this.rules).find(
        (r) =>
          r.chatKey.startsWith('handle:@') &&
          !claimedHandles.has(r.chatKey) &&
          normalizeTitleForMatch(r.title) === normTitle,
      );
      if (titleMatch) return titleMatch;
    }
    return null;
  }

  private resolveParentChannelKey(): string | null {
    if (!this.activeChatKey) return null;
    if (!this.inCommentSection) return this.resolveCanonicalRuleKey(this.activeChatKey);

    let candidate: string | null = null;
    if (this.lastChannelKey && this.lastChannelKey !== this.activeChatKey) {
      candidate = this.resolveCanonicalRuleKey(this.lastChannelKey);
    } else if (this.previousChannelKey && this.previousChannelKey !== this.activeChatKey) {
      candidate = this.resolveCanonicalRuleKey(this.previousChannelKey);
    } else {
      const hints = this.adapter.getParentChannelHints?.();
      const canonicalHintKey = hints?.chatKey ? this.resolveCanonicalRuleKey(hints.chatKey) : null;
      if (canonicalHintKey && canonicalHintKey !== this.activeChatKey && this.rules[canonicalHintKey]) {
        candidate = canonicalHintKey;
      } else if (hints?.title) {
        const normalizedTitle = normalizeTitleForMatch(hints.title);
        const titleMatch = Object.values(this.rules).find(
          (r) => !r.chatKey.startsWith('comment:') && normalizeTitleForMatch(r.title) === normalizedTitle,
        );
        if (titleMatch) {
          candidate = titleMatch.chatKey;
        }
      }
      if (!candidate && this.discussionLinks[this.activeChatKey]) {
        candidate = this.resolveCanonicalRuleKey(this.discussionLinks[this.activeChatKey]!);
      }
      if (!candidate && canonicalHintKey && canonicalHintKey !== this.activeChatKey) {
        candidate = canonicalHintKey;
      }
    }

    if (
      candidate &&
      candidate !== this.activeChatKey &&
      this.discussionLinks[this.activeChatKey] !== candidate
    ) {
      this.discussionLinks[this.activeChatKey] = candidate;
      void saveDiscussionParentLink(this.activeChatKey, candidate);
    }

    return candidate ?? this.activeChatKey;
  }

  private getActiveRuleKey(): string | null {
    if (!this.activeChatKey) return null;
    if (!this.inCommentSection) return this.resolveCanonicalRuleKey(this.activeChatKey);
    const parentKey = this.resolveParentChannelKey();
    if (parentKey && parentKey !== this.activeChatKey) {
      return this.activeChatKey;
    }
    return `comment:${this.activeChatKey}`;
  }

  private getEffectiveTargetLang(): TargetLang {
    if (!this.activeChatKey) return 'off';
    if (!this.inCommentSection) {
      const ruleKey = this.getActiveRuleKey();
      return (ruleKey ? this.rules[ruleKey]?.targetLang : undefined) ?? 'off';
    }
    const commentKey = this.getActiveRuleKey();
    if (commentKey && this.rules[commentKey]) {
      return this.rules[commentKey]!.targetLang;
    }
    if (this.settings.autoTranslateComments) {
      const parentKey = this.resolveParentChannelKey() ?? this.activeChatKey;
      const canonicalParent = this.resolveCanonicalRuleKey(parentKey) ?? parentKey;
      return this.rules[canonicalParent]?.targetLang ?? 'off';
    }
    return 'off';
  }

  private getEffectiveSourceFilter(): SourceFilter {
    if (this.inCommentSection) {
      const commentKey = this.getActiveRuleKey();
      if (commentKey && this.rules[commentKey]?.sourceFilter) {
        return this.rules[commentKey]!.sourceFilter!;
      }
      if (this.settings.autoTranslateComments) {
        const parentKey = this.resolveParentChannelKey() ?? this.activeChatKey;
        const canonicalParent = this.resolveCanonicalRuleKey(parentKey) ?? parentKey;
        if (canonicalParent && this.rules[canonicalParent]?.sourceFilter) {
          return this.rules[canonicalParent]!.sourceFilter!;
        }
      }
      return this.settings.defaultSourceFilter;
    }
    const ruleKey = this.getActiveRuleKey();
    if (ruleKey && this.rules[ruleKey]?.sourceFilter) {
      return this.rules[ruleKey]!.sourceFilter!;
    }
    return this.settings.defaultSourceFilter;
  }

  private ensureChatsContainerObserved(): void {
    const container =
      document.querySelector<HTMLElement>('#column-center .chats-container') ??
      document.querySelector<HTMLElement>('#column-center') ??
      document.querySelector<HTMLElement>('#MiddleColumn') ??
      document.querySelector<HTMLElement>('#main') ??
      document.querySelector<HTMLElement>('main');
    if (container === this.observedChatsContainer) return;

    this.chatsContainerObserver?.disconnect();
    this.observedChatsContainer = container;
    if (!container) return;

    const isMultiSiteRoom = this.adapter.siteId === 'discord' || this.adapter.siteId === 'whatsapp';
    this.chatsContainerObserver = new MutationObserver((mutations) => {
      const hrefChanged = window.location.href !== this.lastHref;
      if (hrefChanged) {
        this.lastHref = window.location.href;
      }
      const relevant =
        hrefChanged ||
        mutations.some((m) => {
          if (m.type === 'attributes') {
            return (
              m.target instanceof Element &&
              !m.target.hasAttribute('data-tgtr-state') &&
              (m.target.matches('.chat, .tabs-tab, .topbar, .sidebar-header, .MiddleHeader') ||
                (isMultiSiteRoom &&
                  m.target.matches('header, [data-list-id="chat-messages"], [role="application"], [data-id]')) ||
                Boolean(m.target.closest('.topbar, .sidebar-header, .chat-info, .MiddleHeader')))
            );
          }
          if (m.type === 'childList') {
            const targetEl = m.target instanceof Element ? m.target : null;
            if (
              targetEl &&
              (targetEl === container ||
                targetEl.matches(
                  '.chats-container, #MiddleColumn, .topbar, .sidebar-header, .chat-info, .MiddleHeader',
                ) ||
                (isMultiSiteRoom &&
                  targetEl.matches('#main, main, header, [data-list-id="chat-messages"], [role="application"]')))
            ) {
              return true;
            }
            return Array.from(m.addedNodes)
              .concat(Array.from(m.removedNodes))
              .some(
                (n) =>
                  n instanceof Element &&
                  n.getAttribute('data-tgtr-owned') !== 'true' &&
                  (n.matches('.chat, .tabs-tab, .topbar, .sidebar-header, .MiddleHeader, .MessageList, .bubbles, .input-message-input') ||
                    (isMultiSiteRoom &&
                      n.matches('header, [data-list-id="chat-messages"], [role="application"], [data-id]'))),
              );
          }
          return false;
        });
      if (relevant) {
        this.checkChatSwitch();
        this.ensureMessageListObserved();
      }

      const hasChromeChange = mutations.some((m) => {
        if (m.type === 'characterData' && isOwnTextMutation(m.target)) {
          return false;
        }
        const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
        if (!targetEl || targetEl.closest('[data-tgtr-owned="true"]')) return false;
        if (m.type === 'attributes') {
          if (targetEl.hasAttribute('data-tgtr-state')) return false;
          return targetEl.matches('.pinned-message, .pinned-container, .HeaderPinnedMessageWrapper');
        }
        if (
          targetEl.closest(
            '.pinned-message, .pinned-container, .topbar-floating-plates, .HeaderPinnedMessageWrapper, .chat-info, .ChatInfo',
          )
        ) {
          return true;
        }
        if (m.type === 'childList') {
          return Array.from(m.addedNodes)
            .concat(Array.from(m.removedNodes))
            .some(
              (n) =>
                n instanceof Element &&
                n.getAttribute('data-tgtr-owned') !== 'true' &&
                (n.matches('.pinned-message, .pinned-container, .pinned-message-subtitle, .animated-super-row, .HeaderPinnedMessageWrapper') ||
                  Boolean(n.querySelector('.pinned-message, .pinned-container, .HeaderPinnedMessageWrapper'))),
            );
        }
        return false;
      });
      if (hasChromeChange) {
        this.scheduleChromeScan();
      }
    });

    this.chatsContainerObserver.observe(container, {
      childList: true,
      attributes: true,
      subtree: true,
      characterData: true,
      attributeFilter: ['class', 'style', 'data-type', 'data-placeholder'],
    });
  }

  private adjustActiveTranslations(delta: 1 | -1): void {
    const prevActive = this.activeTranslations > 0;
    this.activeTranslations = Math.max(0, this.activeTranslations + delta);
    if (prevActive !== (this.activeTranslations > 0)) {
      this.syncPill();
    }
  }

  private computePillRightOffset(): number {
    const center =
      document.querySelector<HTMLElement>('#column-center .chat.active, #column-center, #MiddleColumn, #main, main') ??
      this.observedChatsContainer;
    if (!center) return 18;
    const rect = center.getBoundingClientRect();
    const vw = window.innerWidth || 0;
    if (!rect || rect.width <= 0 || vw <= 0) return 18;
    const inset = Math.round(vw - rect.right + 18);
    return inset >= 18 && inset <= vw - 220 ? inset : 18;
  }

  private syncSurfaceThemeAttr(): void {
    document.documentElement?.setAttribute(
      'data-tgtr-surface-theme',
      this.adapter.isDarkTheme() ? 'dark' : 'light',
    );
  }

  private syncPill(): void {
    this.syncSurfaceThemeAttr();
    const targetLang = this.getEffectiveTargetLang();
    const hasChatPanel = this.isChatPanelOpen();
    const show = Boolean(
      this.isSiteEnabled() &&
      this.settings.showFloatingPill &&
      this.activeChatKey &&
      hasChatPanel,
    );
    const chatFallback = t('popup_client_chat');
    const pillTitle = this.inCommentSection
      ? `${this.activeChatTitle || this.activeChatKey || chatFallback} \u00b7 ${t('ch_key_comments')}`
      : (this.activeChatTitle || this.activeChatKey || chatFallback);
    const ruleKey = this.getActiveRuleKey() ?? this.activeChatKey;
    const showOffer =
      this.settings.autoOfferForeignChat &&
      targetLang === 'off' &&
      !this.inCommentSection &&
      this.activeAutoOffer &&
      this.activeAutoOffer.chatKey === ruleKey
        ? { label: this.activeAutoOffer.label }
        : null;
    this.pill.update({
      visible: show,
      dark: this.adapter.isDarkTheme(),
      targetLang,
      quickLangs: this.settings.quickLangs,
      chatTitle: pillTitle,
      showCatchup: show,
      translating: this.activeTranslations > 0,
      autoOffer: showOffer,
      rightOffsetPx: this.computePillRightOffset(),
      siteId: this.adapter.siteId,
      layout: this.pillLayout,
    });
  }

  private async dismissCurrentAutoOffer(): Promise<void> {
    const keys = [this.getActiveRuleKey(), this.activeChatKey].filter(
      (k): k is string => Boolean(k),
    );
    for (const k of keys) {
      this.dismissedAutoOffers[k] = Date.now();
    }
    this.activeAutoOffer = null;
    this.syncPill();
    for (const k of keys) {
      await dismissAutoOffer(k);
    }
  }

  private evaluateAutoOffer(): void {
    if (
      !this.isSiteEnabled() ||
      !this.settings.autoOfferForeignChat ||
      !this.activeChatKey ||
      this.inCommentSection
    ) {
      if (this.activeAutoOffer !== null) {
        this.activeAutoOffer = null;
        this.syncPill();
      }
      return;
    }

    const ruleKey = this.getActiveRuleKey() ?? this.activeChatKey;
    if (
      this.getEffectiveTargetLang() !== 'off' ||
      (ruleKey && ruleKey in this.rules) ||
      this.activeChatKey in this.rules ||
      (ruleKey && Boolean(this.dismissedAutoOffers[ruleKey])) ||
      Boolean(this.dismissedAutoOffers[this.activeChatKey])
    ) {
      if (this.activeAutoOffer !== null) {
        this.activeAutoOffer = null;
        this.syncPill();
      }
      return;
    }

    const listEl = this.observedListEl ?? this.adapter.getMessageListContainer();
    if (!listEl) return;
    const msgs = this.adapter.findMessages(listEl);
    const polls = this.adapter.findPollItems?.(listEl) ?? [];
    const previews = this.adapter.findLinkPreviewItems?.(listEl) ?? [];
    const texts = msgs.concat(polls, previews).map((m) => m.plainText);

    const analysis = analyzeForeignScriptRatio(texts);
    if (analysis.shouldOffer) {
      if (
        this.activeAutoOffer?.chatKey !== ruleKey ||
        this.activeAutoOffer?.label !== analysis.dominantLabel
      ) {
        this.activeAutoOffer = { chatKey: ruleKey, label: analysis.dominantLabel };
        this.syncPill();
      }
    } else if (this.activeAutoOffer !== null) {
      this.activeAutoOffer = null;
      this.syncPill();
    }
  }

  private checkChatSwitch(): void {
    const nextKey = this.adapter.getActiveChatKey();
    const nextTitle = this.adapter.getActiveChatTitle();
    const nextIsComment = this.adapter.isCommentSectionOpen();
    const nextPanelOpen = this.isChatPanelOpen();

    if (!nextIsComment && nextKey && nextKey !== this.lastChannelKey) {
      if (this.lastChannelKey) {
        this.previousChannelKey = this.lastChannelKey;
      }
      this.lastChannelKey = nextKey;
    }

    if (nextTitle && nextTitle !== this.activeChatTitle) {
      this.activeChatTitle = nextTitle;
      this.syncPill();
    }

    if (
      nextKey === this.activeChatKey &&
      nextIsComment === this.inCommentSection &&
      nextPanelOpen === this.chatPanelOpen
    ) {
      if (!nextIsComment && nextKey && nextPanelOpen) {
        this.recordVerifiedPeerAlias(nextKey, false);
      }
      return;
    }

    const prevActiveKey = this.activeChatKey;
    this.activeChatKey = nextKey;
    this.activeChatTitle = nextTitle;
    this.inCommentSection = nextIsComment;
    this.chatPanelOpen = nextPanelOpen;
    if (!nextIsComment && nextKey && nextKey !== this.lastChannelKey) {
      if (this.lastChannelKey) {
        this.previousChannelKey = this.lastChannelKey;
      }
      this.lastChannelKey = nextKey;
    }
    if (prevActiveKey === null && !nextIsComment && nextKey && nextPanelOpen) {
      this.recordVerifiedPeerAlias(nextKey, true);
    }
    if (nextIsComment) {
      const resolvedParent = this.resolveParentChannelKey();
      if (resolvedParent && resolvedParent !== nextKey) {
        this.lastChannelKey = resolvedParent;
      }
    }

    this.sessionNonce++;
    this.catchupNonce++;
    this.catchupSnapshot = null;
    this.activeTranslations = 0;
    this.translatedCount = 0;
    this.activeAutoOffer = null;
    this.activeHeaderTitleEl = null;
    this.activePinnedEl = null;
    this.lastInputSession = null;
    this.inputOverlayStatus = 'idle';
    this.inputErrorMessage = undefined;
    this.inputComposeFocused = false;
    this.popover.hideImmediate();
    this.catchupPanel.update({ open: false, dark: this.adapter.isDarkTheme() });
    if (this.switchSettleTimer !== null) {
      window.clearTimeout(this.switchSettleTimer);
      this.switchSettleTimer = null;
    }
    if (this.switchRecheckTimer !== null) {
      window.clearTimeout(this.switchRecheckTimer);
      this.switchRecheckTimer = null;
    }
    this.ensureChatsContainerObserved();
    this.ensureSidebarObserved();
    this.syncPill();
    this.refreshInputOverlay();
    this.ensureMessageListObserved();

    // Always run late settle checks even if initial target is 'off', because Web K updates
    // data-type="discussion" / "Comments" header asynchronously after hashchange.
    const nonce = this.sessionNonce;
    this.switchSettleTimer = window.setTimeout(() => {
      this.switchSettleTimer = null;
      if (nonce !== this.sessionNonce) return;
      this.checkChatSwitch();
      this.recordVerifiedPeerAlias(this.activeChatKey, false);
      this.ensureMessageListObserved();
      const ruleKey = this.getActiveRuleKey() ?? this.activeChatKey;
      if (this.getEffectiveTargetLang() !== 'off' || (ruleKey && ruleKey in this.rules)) {
        this.captureAvatarForKeys(
          [ruleKey, this.activeChatKey, this.inCommentSection ? this.resolveParentChannelKey() : null],
          this.adapter.getActiveChatAvatarElement?.() ?? null,
        );
      }
      if (this.getEffectiveTargetLang() === 'off') {
        this.evaluateAutoOffer();
      } else {
        this.scheduleScan(false);
      }
    }, 120);
    this.switchRecheckTimer = window.setTimeout(() => {
      this.switchRecheckTimer = null;
      if (nonce !== this.sessionNonce) return;
      this.checkChatSwitch();
      this.recordVerifiedPeerAlias(this.activeChatKey, false);
      this.ensureMessageListObserved();
      const ruleKey = this.getActiveRuleKey() ?? this.activeChatKey;
      if (this.getEffectiveTargetLang() !== 'off' || (ruleKey && ruleKey in this.rules)) {
        this.captureAvatarForKeys(
          [ruleKey, this.activeChatKey, this.inCommentSection ? this.resolveParentChannelKey() : null],
          this.adapter.getActiveChatAvatarElement?.() ?? null,
        );
      }
      if (this.getEffectiveTargetLang() === 'off') {
        this.evaluateAutoOffer();
      }
    }, 380);

    if (!this.isSiteEnabled() || !nextPanelOpen || this.getEffectiveTargetLang() === 'off') {
      this.restoreActiveChatSurface();
      this.evaluateAutoOffer();
      if (this.isSiteEnabled()) {
        this.scheduleSidebarScan(false);
      }
      return;
    }

    this.scheduleScan(false);
    this.scheduleSidebarScan(false);
  }

  private ensureMessageListObserved(): void {
    const listEl = this.adapter.getMessageListContainer();
    if (listEl === this.observedListEl) return;

    this.listObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.observedListEl = listEl;

    if (!listEl) return;

    this.listObserver = new MutationObserver((mutations) => {
      // Ignore mutations caused exclusively by TeleGloss's own injected nodes or text writes.
      const hasExternalChange = mutations.some((m) => {
        if (m.type === 'characterData' && isOwnTextMutation(m.target)) {
          return false;
        }
        const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
        if (targetEl?.closest('[data-tgtr-owned="true"]')) return false;
        if (m.type === 'childList') {
          const allOwned =
            Array.from(m.addedNodes).every((n) => n instanceof Element && n.getAttribute('data-tgtr-owned') === 'true') &&
            Array.from(m.removedNodes).every((n) => n instanceof Element && n.getAttribute('data-tgtr-owned') === 'true');
          if (allOwned) return false;
        }
        return true;
      });

      if (hasExternalChange) {
        if (this.getEffectiveTargetLang() === 'off') {
          this.evaluateAutoOffer();
        } else {
          this.scheduleScan(false);
        }
      }
    });

    this.listObserver.observe(listEl, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const bubble = entry.target as HTMLElement;
            const extracted = this.adapter.extractMessageFromBubble(bubble);
            if (extracted) {
              void this.processMessage(extracted);
            }
            const quote = this.adapter.extractReplyQuoteFromBubble?.(bubble);
            if (quote) {
              void this.processMessage(quote);
            }
            const service = this.adapter.extractServiceMessageFromBubble?.(bubble);
            if (service) {
              void this.processMessage(service);
            }
            const polls = this.adapter.extractPollItemsFromBubble?.(bubble) ?? [];
            for (const pollItem of polls) {
              void this.processMessage(pollItem);
            }
            const previews = this.adapter.extractLinkPreviewItemsFromBubble?.(bubble) ?? [];
            for (const previewItem of previews) {
              void this.processMessage(previewItem);
            }
            const extras = this.adapter.extractExtraItemsFromBubble?.(bubble) ?? [];
            for (const extraItem of extras) {
              void this.processMessage(extraItem);
            }
          }
        },
        {
          root: null,
          rootMargin: '500px 0px',
          threshold: 0.01,
        },
      );
    }

    if (this.getEffectiveTargetLang() === 'off') {
      this.evaluateAutoOffer();
    } else {
      this.scheduleScan(true);
    }
  }

  private ensureSidebarObserved(): void {
    const sidebarEl = this.adapter.getSidebarContainer?.() ?? null;
    if (sidebarEl === this.observedSidebarEl) return;

    this.sidebarObserver?.disconnect();
    this.observedSidebarEl = sidebarEl;
    if (!sidebarEl) return;

    this.sidebarObserver = new MutationObserver((mutations) => {
      const hasExternalChange = mutations.some((m) => {
        if (m.type === 'characterData' && isOwnTextMutation(m.target)) {
          return false;
        }
        const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
        if (targetEl?.closest('[data-tgtr-owned="true"]')) return false;
        if (m.type === 'childList') {
          const allOwned =
            Array.from(m.addedNodes).every((n) => n instanceof Element && n.getAttribute('data-tgtr-owned') === 'true') &&
            Array.from(m.removedNodes).every((n) => n instanceof Element && n.getAttribute('data-tgtr-owned') === 'true');
          if (allOwned) return false;
        }
        return true;
      });

      if (hasExternalChange) {
        this.scheduleSidebarScan(false);
      }
    });

    this.sidebarObserver.observe(sidebarEl, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    this.scheduleSidebarScan(true);
  }

  private handleContextInvalidated(): void {
    if (this.contextInvalidated) return;
    this.contextInvalidated = true;
    if (this.scanTimer !== null) {
      window.clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
    if (this.sidebarScanTimer !== null) {
      window.clearTimeout(this.sidebarScanTimer);
      this.sidebarScanTimer = null;
    }
    if (this.chromeScanTimer !== null) {
      window.clearTimeout(this.chromeScanTimer);
      this.chromeScanTimer = null;
    }
    this.listObserver?.disconnect();
    this.chatsContainerObserver?.disconnect();
    this.sidebarObserver?.disconnect();
    this.rootObserver?.disconnect();
    this.intersectionObserver?.disconnect();
  }

  private scheduleSidebarScan(forceImmediate: boolean): void {
    if (this.contextInvalidated) return;
    const sidebarRoot = this.observedSidebarEl ?? this.adapter.getSidebarContainer?.() ?? null;
    if (!this.isSiteEnabled()) {
      if (this.sidebarScanTimer !== null) {
        window.clearTimeout(this.sidebarScanTimer);
        this.sidebarScanTimer = null;
      }
      if (sidebarRoot) {
        restoreAllMessages(sidebarRoot);
      }
      return;
    }
    if (forceImmediate) {
      if (this.sidebarScanTimer !== null) {
        window.clearTimeout(this.sidebarScanTimer);
        this.sidebarScanTimer = null;
      }
      this.scanSidebar();
      return;
    }
    if (this.sidebarScanTimer !== null) return;
    this.sidebarScanTimer = window.setTimeout(() => {
      this.sidebarScanTimer = null;
      this.scanSidebar();
    }, SIDEBAR_SCAN_THROTTLE_MS);
  }

  private scheduleChromeScan(): void {
    if (this.contextInvalidated || !this.isSiteEnabled() || this.getEffectiveTargetLang() === 'off') return;
    if (this.chromeScanTimer !== null) return;
    this.chromeScanTimer = window.setTimeout(() => {
      this.chromeScanTimer = null;
      this.scanActiveChrome();
    }, CHROME_SCAN_THROTTLE_MS);
  }

  private scanActiveChrome(): void {
    if (!this.isSiteEnabled()) return;
    const targetLang = this.getEffectiveTargetLang();
    if (targetLang === 'off') return;

    const headerItem = this.adapter.findActiveHeaderTitle?.();
    if (headerItem) {
      this.activeHeaderTitleEl = headerItem.textContainer;
      void this.processMessage(headerItem);
    }

    const pinnedItem = this.adapter.findPinnedMessage?.();
    if (pinnedItem) {
      this.activePinnedEl = pinnedItem.textContainer;
      void this.processMessage(pinnedItem);
    }

    const mediaCaption = this.adapter.findMediaViewerCaption?.();
    if (mediaCaption) {
      void this.processMessage(mediaCaption);
    }

    const bioItems = this.adapter.findProfileBioItems?.() ?? [];
    for (const bioItem of bioItems) {
      void this.processMessage(bioItem);
    }
  }

  private scanSidebar(): void {
    const sidebarRoot = this.observedSidebarEl ?? this.adapter.getSidebarContainer?.() ?? null;
    if (!sidebarRoot) return;
    if (!this.isSiteEnabled()) {
      restoreAllMessages(sidebarRoot);
      return;
    }

    const rows = this.adapter.findSidebarRows?.(sidebarRoot) ?? [];
    for (const row of rows) {
      const rule = this.resolveSidebarRowRule(row);
      if (rule && row.avatarElement) {
        this.captureAvatarForKeys([rule.chatKey, ...row.chatKeys], row.avatarElement);
      }
      if (rule && rule.targetLang !== 'off') {
        const targetLang = rule.targetLang;
        const sourceFilter = rule.sourceFilter ?? this.settings.defaultSourceFilter;
        if (row.titleItem) {
          void this.processMessage(row.titleItem, false, {
            targetLang,
            sourceFilter,
            nonceKind: 'sidebar',
            chatKeys: row.chatKeys,
          });
        }
        if (row.previewItem) {
          void this.processMessage(row.previewItem, false, {
            targetLang,
            sourceFilter,
            nonceKind: 'sidebar',
            chatKeys: row.chatKeys,
          });
        }
      } else {
        if (row.titleItem?.textContainer.hasAttribute('data-tgtr-state')) {
          restoreMessage(row.titleItem.textContainer);
          this.recordsByContainer.delete(row.titleItem.textContainer);
        }
        if (row.previewItem?.textContainer.hasAttribute('data-tgtr-state')) {
          restoreMessage(row.previewItem.textContainer);
          this.recordsByContainer.delete(row.previewItem.textContainer);
        }
        const staleEls = row.rowElement.querySelectorAll<HTMLElement>('[data-tgtr-state]');
        for (const el of staleEls) {
          restoreMessage(el);
          this.recordsByContainer.delete(el);
        }
      }
    }
  }

  private scheduleScan(forceImmediate: boolean): void {
    if (this.contextInvalidated || !this.isSiteEnabled() || this.getEffectiveTargetLang() === 'off') return;
    if (forceImmediate) {
      if (this.scanTimer !== null) {
        window.clearTimeout(this.scanTimer);
        this.scanTimer = null;
      }
      this.lastScanAt = Date.now();
      this.scanVisibleMessages();
      return;
    }

    // Do not clear an already-pending timer so streaming DOM mutations cannot starve scanning.
    if (this.scanTimer !== null) return;
    const elapsed = Date.now() - this.lastScanAt;
    const delay =
      elapsed >= SCAN_THROTTLE_MS ? SCAN_LEADING_MS : Math.max(SCAN_LEADING_MS, SCAN_THROTTLE_MS - elapsed);

    this.scanTimer = window.setTimeout(() => {
      this.scanTimer = null;
      this.lastScanAt = Date.now();
      this.scanVisibleMessages();
    }, delay);
  }

  private scanVisibleMessages(): void {
    if (this.contextInvalidated || !this.isSiteEnabled()) return;
    const targetLang = this.getEffectiveTargetLang();
    if (targetLang === 'off') return;

    if (this.adapter.getMessageListContainer() !== this.observedListEl) {
      this.ensureMessageListObserved();
    }
    const root = this.observedListEl ?? this.adapter.getMessageListContainer();
    if (!root) return;

    const messages = this.adapter.findMessages(root);
    const quotes = this.adapter.findReplyQuotes?.(root) ?? [];
    const services = this.adapter.findServiceMessages?.(root) ?? [];
    const polls = this.adapter.findPollItems?.(root) ?? [];
    const previews = this.adapter.findLinkPreviewItems?.(root) ?? [];
    const extras = this.adapter.findExtraItems?.(root) ?? [];
    const items = messages.concat(quotes, services, polls, previews, extras);
    const vh = window.innerHeight || 900;

    for (const item of items) {
      if (this.intersectionObserver) {
        if (!this.observedBubbles.has(item.bubbleElement)) {
          this.observedBubbles.add(item.bubbleElement);
          this.intersectionObserver.observe(item.bubbleElement);
        }
        // Also immediately process items already inside/near viewport (important after toggle or edit).
        const rect = item.bubbleElement.getBoundingClientRect();
        const nearViewport = rect.width === 0 || (rect.bottom >= -500 && rect.top <= vh + 500);
        if (nearViewport) {
          void this.processMessage(item);
        }
      } else {
        void this.processMessage(item);
      }
    }

    this.scanActiveChrome();
  }

  /** Translates a message again later when part of it stayed foreign because a request failed. */
  private scheduleCompletion(
    msg: ExtractedMessage,
    hash: string,
    override?: Parameters<TeleGlossController['processMessage']>[2],
  ): void {
    const { textContainer } = msg;
    const last = this.completionTries.get(textContainer);
    const count = last?.hash === hash ? last.count + 1 : 1;
    if (count > COMPLETION_DELAYS_MS.length) return;
    this.completionTries.set(textContainer, { hash, count });
    const isSidebar = override?.nonceKind === 'sidebar';
    const currentNonce = () => (isSidebar ? this.sidebarNonce : this.sessionNonce);
    const nonce = currentNonce();
    window.setTimeout(() => {
      const rec = this.recordsByContainer.get(textContainer);
      if (nonce !== currentNonce() || !textContainer.isConnected || rec?.hash !== hash || rec.peekingOriginal) return;
      this.completionDue.add(textContainer);
      void this.processMessage(msg, false, override);
    }, COMPLETION_DELAYS_MS[count - 1]);
  }

  private async processMessage(
    msg: ExtractedMessage,
    forceRetry = false,
    override?: {
      targetLang: ActiveTargetLang;
      sourceFilter: SourceFilter;
      nonceKind: 'chat' | 'sidebar';
      chatKeys?: string[];
    },
  ): Promise<void> {
    if (this.contextInvalidated || !this.isSiteEnabled()) return;
    const targetLang = override?.targetLang ?? this.getEffectiveTargetLang();
    if (targetLang === 'off') return;
    const sourceFilter = override?.sourceFilter ?? this.getEffectiveSourceFilter();
    const isSidebar = override?.nonceKind === 'sidebar';
    const isCompact = isCompactSurface(msg);
    const expectedRowPeerId = isSidebar ? msg.bubbleElement.getAttribute('data-peer-id') : undefined;

    const { textContainer } = msg;
    const existingRecord = this.recordsByContainer.get(textContainer);

    const completing = this.completionDue.delete(textContainer);
    if (!forceRetry && existingRecord && isRecordIntact(existingRecord)) {
      if (
        !completing &&
        existingRecord.targetLang === targetLang &&
        (isCompact || existingRecord.displayMode === this.settings.displayMode)
      ) {
        return;
      }
      restoreMessage(textContainer);
      this.recordsByContainer.delete(textContainer);
    } else if (existingRecord) {
      // Message nodes were edited or replaced by Telegram (or retrying): clear overlays without reverting Telegram's new text.
      clearOwnedStateOnly(textContainer);
      this.recordsByContainer.delete(textContainer);
    }

    const originalPlainText = extractCleanMessageText(textContainer, msg.preserveMetaSelector);
    if (!originalPlainText) return;

    const segments = collectTranslatableSegments(textContainer, msg.preserveMetaSelector);
    if (segments.length === 0) return;

    const scopeKeys = override?.chatKeys
      ? override.chatKeys
      : [
          this.getActiveRuleKey(),
          this.activeChatKey,
          this.inCommentSection ? this.resolveParentChannelKey() : null,
        ];
    const activeGlossary = resolveActiveGlossary(this.glossaryEntries, scopeKeys, targetLang);
    const glossarySig = computeGlossarySignature(activeGlossary);

    const encodedText = encodeSegmentsForTranslation(segments);
    const hash = hashText(encodedText);
    const desiredSignature = `${this.settings.provider}:${targetLang}:${glossarySig}:${isCompact ? 'compact' : this.settings.displayMode}:${hash}`;

    if (!forceRetry && this.inFlightByContainer.get(textContainer) === desiredSignature) {
      return;
    }

    if (
      (msg.surfaceKind === 'header-title' || msg.surfaceKind === 'sidebar-title') &&
      !hasNonLatinScript(originalPlainText)
    ) {
      if (textContainer.hasAttribute('data-tgtr-state')) {
        restoreMessage(textContainer);
      }
      return;
    }

    const filterDecision = shouldTranslateText(
      originalPlainText,
      targetLang,
      sourceFilter,
      this.settings.antiIndoBakuGuard,
    );
    if (!filterDecision.shouldTranslate) {
      if (textContainer.hasAttribute('data-tgtr-state')) {
        restoreMessage(textContainer);
      }
      return;
    }

    const originalFragment = cloneSanitizedOriginal(textContainer, msg.preserveMetaSelector);
    const nonce = isSidebar ? this.sidebarNonce : this.sessionNonce;
    const currentNonce = () => (isSidebar ? this.sidebarNonce : this.sessionNonce);
    const cacheText = segmentsCacheText(segments);
    const cacheKey = makeCacheKey(this.settings.provider, targetLang, cacheText, segments.length, glossarySig);
    const cached = !forceRetry ? await this.cache.get(cacheKey) : null;

    if (nonce !== currentNonce() || !textContainer.isConnected) return;

    if (cached) {
      const cachedDecoded = unpackSegments(cached.translatedText, segments.length);
      if (cachedDecoded) {
        this.applyResult(
          msg,
          hash,
          targetLang,
          originalPlainText,
          originalFragment,
          segments,
          cachedDecoded,
          cached.detectedSourceLang,
          Boolean(existingRecord),
          isSidebar,
          expectedRowPeerId,
        );
        return;
      }
    }

    this.inFlightByContainer.set(textContainer, desiredSignature);
    if (!isCompact) {
      renderLoadingState(textContainer, hash);
    }
    if (!isSidebar) {
      this.adjustActiveTranslations(1);
    }

    try {
      const req: TranslateRequestMessage = {
        type: 'TRANSLATE_REQUEST',
        text: encodedText,
        targetLang,
        ...(activeGlossary.length > 0 ? { glossary: activeGlossary } : {}),
      };
      const res = await getBrowserApi().sendMessage<TranslateResponseMessage>(req);
      if (nonce !== currentNonce() || !textContainer.isConnected) return;

      if (!res || !res.ok) {
        if (!isCompact) {
          renderErrorState(
            textContainer,
            hash,
            res?.error ?? t('replacer_failed'),
            () => void this.processMessage(msg, true, override),
          );
        }
        return;
      }

      const partial = decodeSegmentsPartially(res.translatedText, segments);
      const missing = segments.filter((_, i) => partial[i] === undefined);
      let detectedSourceLang = res.detectedSourceLang;
      let incomplete = Boolean(res.incomplete);

      if (missing.length > 0) {
        if (missing.length <= 48) {
          const fallback = await this.translateSegmentsWithFallback(
            msg,
            hash,
            missing,
            targetLang,
            activeGlossary,
            nonce,
            currentNonce,
            override,
          );
          if (!fallback) return;
          fillFromFlatTranslation(segments, partial, missing, fallback.decoded);
          incomplete ||= fallback.incomplete;
          if (missing.length === segments.length) detectedSourceLang = fallback.detectedSourceLang;
        } else {
          if (!isCompact) {
            renderErrorState(
              textContainer,
              hash,
              t('replacer_failed'),
              () => void this.processMessage(msg, true, override),
            );
          }
          return;
        }
      }

      const decoded = partial as string[];
      if (incomplete) {
        this.scheduleCompletion(msg, hash, override);
      } else {
        await this.cache.set({
          key: cacheKey,
          translatedText: packSegments(decoded),
          detectedSourceLang,
          provider: res.provider,
        });
      }

      this.applyResult(
        msg,
        hash,
        targetLang,
        originalPlainText,
        originalFragment,
        segments,
        decoded,
        detectedSourceLang,
        Boolean(existingRecord),
        isSidebar,
        expectedRowPeerId,
      );
    } catch (err) {
      if (nonce !== currentNonce() || !textContainer.isConnected) return;
      if (isExtensionContextInvalidatedError(err)) {
        this.handleContextInvalidated();
        if (!isCompact) {
          renderErrorState(textContainer, hash, t('replacer_ext_reloaded'));
        }
        return;
      }
      if (!isCompact) {
        renderErrorState(
          textContainer,
          hash,
          t('input_network_err'),
          () => void this.processMessage(msg, true, override),
        );
      }
    } finally {
      if (!isSidebar && nonce === this.sessionNonce) {
        this.adjustActiveTranslations(-1);
      }
      if (this.inFlightByContainer.get(textContainer) === desiredSignature) {
        this.inFlightByContainer.delete(textContainer);
      }
    }
  }

  private async translateSegmentsWithFallback(
    msg: ExtractedMessage,
    hash: string,
    segments: TextSegment[],
    targetLang: ActiveTargetLang,
    activeGlossary: GlossaryEntry[],
    nonce: number,
    currentNonce: () => number,
    override?: {
      targetLang: ActiveTargetLang;
      sourceFilter: SourceFilter;
      nonceKind: 'chat' | 'sidebar';
      chatKeys?: string[];
    },
  ): Promise<{ decoded: string[]; detectedSourceLang: string; incomplete: boolean } | null> {
    const CHUNK_SIZE = 6;
    const isCompact = isCompactSurface(msg);
    const allDecoded: string[] = [];
    let detectedSourceLang = 'auto';
    let incomplete = false;

    for (let start = 0; start < segments.length; start += CHUNK_SIZE) {
      const chunk = segments.slice(start, start + CHUNK_SIZE);
      if (chunk.length === 1) {
        const single = await this.translateSegmentsIndividually(
          msg,
          hash,
          chunk,
          targetLang,
          activeGlossary,
          nonce,
          currentNonce,
          override,
        );
        if (!single) return null;
        incomplete ||= single.incomplete;
        allDecoded.push(...single.decoded);
        if (single.detectedSourceLang !== 'auto') detectedSourceLang = single.detectedSourceLang;
        continue;
      }

      const chunkRes = await getBrowserApi().sendMessage<TranslateResponseMessage>({
        type: 'TRANSLATE_REQUEST',
        text: encodeSegmentsForTranslation(chunk, true),
        targetLang,
        ...(activeGlossary.length > 0 ? { glossary: activeGlossary } : {}),
      } satisfies TranslateRequestMessage);

      if (nonce !== currentNonce() || !msg.textContainer.isConnected) return null;
      if (!chunkRes || !chunkRes.ok) {
        if (!isCompact) {
          renderErrorState(
            msg.textContainer,
            hash,
            chunkRes?.error ?? t('replacer_failed'),
            () => void this.processMessage(msg, true, override),
          );
        }
        return null;
      }

      if (chunkRes.detectedSourceLang && chunkRes.detectedSourceLang !== 'auto') {
        detectedSourceLang = chunkRes.detectedSourceLang;
      }

      const chunkDecoded = decodeTranslatedSegments(chunkRes.translatedText, chunk.length);
      if (chunkDecoded) {
        incomplete ||= Boolean(chunkRes.incomplete);
        allDecoded.push(...chunkDecoded);
      } else {
        const singleFallback = await this.translateSegmentsIndividually(
          msg,
          hash,
          chunk,
          targetLang,
          activeGlossary,
          nonce,
          currentNonce,
          override,
        );
        if (!singleFallback) return null;
        incomplete ||= singleFallback.incomplete;
        allDecoded.push(...singleFallback.decoded);
        if (singleFallback.detectedSourceLang !== 'auto') {
          detectedSourceLang = singleFallback.detectedSourceLang;
        }
      }
    }

    return { decoded: allDecoded, detectedSourceLang, incomplete };
  }

  private async translateSegmentsIndividually(
    msg: ExtractedMessage,
    hash: string,
    segments: TextSegment[],
    targetLang: ActiveTargetLang,
    activeGlossary: GlossaryEntry[],
    nonce: number,
    currentNonce: () => number,
    override?: {
      targetLang: ActiveTargetLang;
      sourceFilter: SourceFilter;
      nonceKind: 'chat' | 'sidebar';
      chatKeys?: string[];
    },
  ): Promise<{ decoded: string[]; detectedSourceLang: string; incomplete: boolean } | null> {
    const isCompact = isCompactSurface(msg);
    const uniqueCores = [...new Set(segments.map((s) => s.core))];
    const translatedMap = new Map<string, string>();
    let detectedSourceLang = 'auto';
    let incomplete = false;

    for (const core of uniqueCores) {
      const res = await getBrowserApi().sendMessage<TranslateResponseMessage>({
        type: 'TRANSLATE_REQUEST',
        text: core,
        targetLang,
        ...(activeGlossary.length > 0 ? { glossary: activeGlossary } : {}),
      } satisfies TranslateRequestMessage);

      if (nonce !== currentNonce() || !msg.textContainer.isConnected) return null;
      if (!res || !res.ok) {
        if (!isCompact) {
          renderErrorState(
            msg.textContainer,
            hash,
            res?.error ?? t('replacer_failed'),
            () => void this.processMessage(msg, true, override),
          );
        }
        return null;
      }
      incomplete ||= Boolean(res.incomplete);
      translatedMap.set(core, res.translatedText.trim() || core);
      if (res.detectedSourceLang && res.detectedSourceLang !== 'auto') {
        detectedSourceLang = res.detectedSourceLang;
      }
    }

    return {
      decoded: segments.map((s) => translatedMap.get(s.core) ?? s.core),
      detectedSourceLang,
      incomplete,
    };
  }

  private applyResult(
    msg: ExtractedMessage,
    hash: string,
    targetLang: ActiveTargetLang,
    originalPlainText: string,
    originalFragment: DocumentFragment,
    segments: TextSegment[],
    decodedSegments: string[],
    detectedSourceLang: string,
    hadPrior: boolean,
    isSidebar = false,
    expectedRowPeerId?: string | null,
  ): void {
    if (!msg.textContainer.isConnected) return;
    if (extractCleanMessageText(msg.textContainer, msg.preserveMetaSelector) !== originalPlainText) {
      return;
    }
    if (
      isSidebar &&
      expectedRowPeerId !== undefined &&
      msg.bubbleElement.getAttribute('data-peer-id') !== expectedRowPeerId
    ) {
      return;
    }

    const joinedTranslated = joinTranslatedSegments(segments, decodedSegments);
    const shouldApply = shouldApplyTranslation(
      originalPlainText,
      joinedTranslated,
      detectedSourceLang,
      targetLang,
      this.settings.antiIndoBakuGuard,
    );

    if (!shouldApply) {
      restoreMessage(msg.textContainer);
      return;
    }

    if (!isSidebar && detectedSourceLang && detectedSourceLang !== 'auto') {
      const chatTrackKey = this.getActiveRuleKey() ?? this.activeChatKey;
      const rawDetected = detectedSourceLang.trim().toLowerCase();
      const isIndoMisdetect =
        !hasNonLatinScript(originalPlainText) &&
        (rawDetected === 'ms' || rawDetected === 'jv' || rawDetected === 'su');
      if (!isIndoMisdetect) {
        const normDetected = normalizeInputTargetCode(rawDetected);
        if (chatTrackKey && normDetected.toLowerCase() !== targetLang.toLowerCase()) {
          this.lastDetectedLangByChat.set(chatTrackKey, normDetected);
        }
      }
    }

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]!;
      seg.translatedValue = applyTranslatedSegmentValue(seg, decodedSegments[i] ?? seg.core);
    }

    const record: TranslatedRecord = {
      message: msg,
      hash,
      targetLang,
      translatedText: joinedTranslated,
      detectedSourceLang,
      displayMode: this.settings.displayMode,
      peekingOriginal: false,
      segments,
      originalFragment,
      originalPlainText,
    };

    this.recordsByContainer.set(msg.textContainer, record);
    if (!hadPrior && !isCompactSurface(msg)) this.translatedCount++;

    renderTranslatedState(record, {
      onAttachHoverTrigger: (containerEl, badgeEl, rec, signal) =>
        this.popover.attachTrigger(containerEl, badgeEl, rec, signal),
      onTogglePeekOriginal: (rec) => this.togglePeekOriginal(rec),
    });
  }

  private togglePeekOriginal(record: TranslatedRecord): void {
    record.peekingOriginal = !record.peekingOriginal;
    renderTranslatedState(record, {
      onAttachHoverTrigger: (containerEl, badgeEl, rec, signal) =>
        this.popover.attachTrigger(containerEl, badgeEl, rec, signal),
      onTogglePeekOriginal: (rec) => this.togglePeekOriginal(rec),
    });
  }

  private async runAiAssistForRecord(
    record: TranslatedRecord,
    mode: 'retranslate' | 'explain',
  ) {
    const scopeKeys = [
      this.getActiveRuleKey(),
      this.activeChatKey,
      this.inCommentSection ? this.resolveParentChannelKey() : null,
    ];
    const glossary = resolveActiveGlossary(this.glossaryEntries, scopeKeys, record.targetLang);
    return this.aiBridge.requestMessageAssist(record, mode, glossary);
  }

  private applyAiTranslationToRecord(record: TranslatedRecord, nextText: string): void {
    applyAiTextToRecord(record, nextText, {
      onAttachHoverTrigger: (containerEl, badgeEl, rec, signal) =>
        this.popover.attachTrigger(containerEl, badgeEl, rec, signal),
      onTogglePeekOriginal: (rec) => this.togglePeekOriginal(rec),
    });
  }

  async runSmartCatchup(opts?: {
    lang?: ActiveTargetLang;
    forceRefresh?: boolean;
  }): Promise<void> {
    if (!this.isSiteEnabled() || !this.activeChatKey || !this.isChatPanelOpen()) return;
    const dark = this.adapter.isDarkTheme();
    const rightOffsetPx = this.computePillRightOffset();
    const anchor = this.pill.getAnchorForCatchup();

    let outLang: ActiveTargetLang;
    if (opts?.lang) {
      outLang = opts.lang;
      this.catchupLang = opts.lang;
      this.settings = { ...this.settings, catchupTargetLang: opts.lang };
      void saveGlobalSettings({ catchupTargetLang: opts.lang }).catch(() => {});
    } else {
      const currentTarget = this.getEffectiveTargetLang();
      outLang =
        currentTarget !== 'off'
          ? currentTarget
          : normalizeActiveTargetLang(this.settings.catchupTargetLang, 'en');
      this.catchupLang = outLang;
    }

    let texts: string[];
    let chatTitle: string;
    if (opts?.lang && !opts.forceRefresh && this.catchupSnapshot) {
      texts = this.catchupSnapshot.texts;
      chatTitle = this.catchupSnapshot.title;
    } else {
      const listEl = this.observedListEl ?? this.adapter.getMessageListContainer();
      const msgs = listEl ? this.adapter.findMessages(listEl) : [];
      texts = msgs
        .map((m) => this.recordsByContainer.get(m.textContainer)?.originalPlainText ?? m.plainText)
        .filter(Boolean)
        .slice(-45);
      chatTitle = this.activeChatTitle || this.activeChatKey;
      const snapKey = `${this.activeChatKey}:${hashText(texts.join('\n'))}`;
      if (!opts?.forceRefresh && this.catchupSnapshot?.key === snapKey) {
        this.catchupSnapshot.title = chatTitle;
      } else {
        this.catchupSnapshot = { key: snapKey, texts, title: chatTitle, results: {} };
      }
    }

    const cached = !opts?.forceRefresh ? this.catchupSnapshot.results[outLang] : undefined;
    if (cached?.ok) {
      this.catchupNonce++;
      this.catchupPanel.update({
        open: true,
        dark,
        targetLang: outLang,
        quickLangs: this.settings.quickLangs,
        rightOffsetPx,
        anchor,
        messageCount: texts.length,
        loading: false,
        result: cached,
      });
      return;
    }

    const nonce = ++this.catchupNonce;
    this.catchupPanel.update({
      open: true,
      dark,
      targetLang: outLang,
      quickLangs: this.settings.quickLangs,
      rightOffsetPx,
      anchor,
      messageCount: texts.length,
      loading: true,
    });

    const res = await this.aiBridge.requestCatchup(texts, chatTitle, outLang);
    if (this.destroyed || nonce !== this.catchupNonce) return;
    if (res.ok && this.catchupSnapshot) {
      this.catchupSnapshot.results[outLang] = res;
    }
    this.catchupPanel.update({
      open: true,
      dark,
      targetLang: outLang,
      quickLangs: this.settings.quickLangs,
      rightOffsetPx,
      anchor,
      messageCount: texts.length,
      loading: false,
      result: res,
    });
  }

  async updateActiveChatLanguage(lang: TargetLang): Promise<void> {
    const ruleKey = this.getActiveRuleKey();
    if (!ruleKey) return;
    const canonicalTitle = this.adapter.getActiveChatTitle() || this.activeChatTitle || ruleKey;
    const ruleTitle = this.inCommentSection
      ? `${canonicalTitle} (Komentar)`
      : canonicalTitle;

    this.rules[ruleKey] = {
      chatKey: ruleKey,
      siteId: this.adapter.siteId,
      title: ruleTitle,
      targetLang: lang,
      sourceFilter: this.rules[ruleKey]?.sourceFilter,
      updatedAt: Date.now(),
    };
    if (!this.inCommentSection) {
      this.recordVerifiedPeerAlias(this.activeChatKey, false);
    }
    this.sessionNonce++;
    this.sidebarNonce++;
    this.activeTranslations = 0;
    this.activeAutoOffer = null;
    this.syncPill();
    this.popover.hideImmediate();
    this.restoreActiveChatSurface();
    this.translatedCount = 0;

    if (this.isSiteEnabled() && lang !== 'off') {
      this.scheduleScan(true);
    }
    if (this.isSiteEnabled()) {
      this.scheduleSidebarScan(true);
    }

    const rule = await setChatRule(ruleKey, {
      siteId: this.adapter.siteId,
      title: ruleTitle,
      targetLang: lang,
    });
    this.rules[rule.chatKey] = rule;
    this.captureAvatarForKeys(
      [ruleKey, this.activeChatKey, this.inCommentSection ? this.resolveParentChannelKey() : null],
      this.adapter.getActiveChatAvatarElement?.() ?? null,
      true,
    );
  }

  private captureAvatarForKeys(
    rawKeys: (string | null | undefined)[],
    avatarEl: HTMLElement | null,
    force = false,
  ): void {
    if (!avatarEl) return;
    const keys = rawKeys.filter((k): k is string => Boolean(k));
    if (keys.length === 0) return;
    const targetKeys = force ? keys : keys.filter((k) => !this.capturedAvatarKeys.has(k));
    if (targetKeys.length === 0) return;

    void captureAvatarDataUrlAsync(avatarEl).then((dataUrl) => {
      if (this.destroyed || !dataUrl) return;
      for (const k of targetKeys) {
        this.capturedAvatarKeys.add(k);
        this.pendingAvatarBatch[k] = dataUrl;
      }
      if (this.avatarFlushTimer !== null) return;
      this.avatarFlushTimer = window.setTimeout(() => {
        this.avatarFlushTimer = null;
        const batch = this.pendingAvatarBatch;
        this.pendingAvatarBatch = {};
        if (!this.destroyed && Object.keys(batch).length > 0) {
          void saveChatAvatarsBatch(batch);
        }
      }, 300);
    });
  }

  private resolveDefaultInputTargetLang(draft: string): string {
    const isUsableDetectedLang = (code: string | undefined): code is string =>
      Boolean(code && !['ms', 'jv', 'su'].includes(code.toLowerCase()));

    const ruleKey = this.getActiveRuleKey() ?? this.activeChatKey;
    if (ruleKey) {
      const remembered = this.inputTargetLangByChat.get(ruleKey);
      if (remembered) return remembered;

      const detected = this.lastDetectedLangByChat.get(ruleKey);
      if (isUsableDetectedLang(detected)) return detected;

      const parentKey = this.inCommentSection ? this.resolveParentChannelKey() : null;
      if (parentKey) {
        const parentDetected = this.lastDetectedLangByChat.get(parentKey);
        if (isUsableDetectedLang(parentDetected)) return parentDetected;
      }
    }

    const listEl = this.observedListEl ?? this.adapter.getMessageListContainer();
    const visibleTexts = listEl ? this.adapter.findMessages(listEl).map((m) => m.plainText) : [];
    if (this.activeChatTitle) {
      visibleTexts.push(this.activeChatTitle);
    }
    const inferred = detectDominantOutputLangFromTexts(visibleTexts);
    if (inferred) return inferred;

    if (isLikelyIndonesianLatin(draft)) return 'en';
    if (hasNonLatinScript(draft)) {
      return this.getEffectiveTargetLang() === 'en' ? 'en' : 'id';
    }
    return this.getEffectiveTargetLang() === 'id' ? 'en' : 'id';
  }

  private refreshInputOverlay(): void {
    const dark = this.adapter.isDarkTheme();
    if (!this.isSiteEnabled() || !this.activeChatKey || !this.isChatPanelOpen()) {
      this.composeObserver.disconnect();
      this.inputOverlay.update({
        status: 'hidden',
        dark,
        targetLang: this.currentInputTargetLang,
        anchorEl: null,
      });
      return;
    }

    const composeEl = this.adapter.getComposeInputElement?.() ?? null;
    this.composeObserver.sync(composeEl);
    const anchorEl = this.lastInputSession?.inputEl ?? composeEl;

    if (
      isComposeOverlaySessionStale({
        status: this.inputOverlayStatus,
        composeEl,
        session: this.lastInputSession,
      })
    ) {
      this.lastInputSession = null;
      this.inputOverlayStatus = 'idle';
      this.inputErrorMessage = undefined;
    }

    if (this.inputOverlayStatus !== 'idle') {
      this.inputOverlay.update({
        status: this.inputOverlayStatus,
        dark,
        targetLang: this.currentInputTargetLang,
        anchorEl,
        errorMessage: this.inputErrorMessage,
      });
      return;
    }

    const activeEl = document.activeElement;
    const focused =
      this.inputComposeFocused ||
      Boolean(composeEl && (activeEl === composeEl || (activeEl && composeEl.contains(activeEl))));
    const draft = composeEl ? readComposeText(composeEl) : '';
    const ruleKey = this.getActiveRuleKey() ?? this.activeChatKey;
    const shouldAutoShow =
      this.getEffectiveTargetLang() !== 'off' ||
      this.activeAutoOffer !== null ||
      Boolean(ruleKey && this.inputTargetLangByChat.has(ruleKey));
    if (!composeEl || !focused || !draft || !shouldAutoShow) {
      this.inputOverlay.update({
        status: 'hidden',
        dark,
        targetLang: this.currentInputTargetLang,
        anchorEl: null,
      });
      return;
    }

    const targetLang = this.resolveDefaultInputTargetLang(draft);
    this.currentInputTargetLang = targetLang;
    this.inputOverlay.update({
      status: 'ready',
      dark,
      targetLang,
      anchorEl: composeEl,
    });
  }

  async translateActiveInputBox(overrideTargetLang?: string): Promise<void> {
    if (!this.isSiteEnabled()) return;
    const inputEl =
      this.adapter.getComposeInputElement?.() ?? this.lastInputSession?.inputEl ?? null;
    if (!inputEl || !inputEl.isConnected) return;

    const currentText = readComposeText(inputEl);
    const sourceDraft =
      overrideTargetLang &&
      this.lastInputSession &&
      this.lastInputSession.inputEl === inputEl &&
      currentText === this.lastInputSession.translatedDraft
        ? this.lastInputSession.originalDraft
        : currentText;
    if (!sourceDraft) {
      this.refreshInputOverlay();
      return;
    }

    const ruleKey = this.getActiveRuleKey() ?? this.activeChatKey;
    const targetLang = normalizeInputTargetCode(
      overrideTargetLang ?? this.resolveDefaultInputTargetLang(sourceDraft),
    );
    if (ruleKey) {
      this.inputTargetLangByChat.set(ruleKey, targetLang);
    }
    this.currentInputTargetLang = targetLang;
    this.inputOverlayStatus = 'loading';
    this.inputErrorMessage = undefined;
    this.refreshInputOverlay();

    const scopeKeys = [
      ruleKey,
      this.activeChatKey,
      this.inCommentSection ? this.resolveParentChannelKey() : null,
    ];
    const activeGlossary = resolveActiveGlossary(this.glossaryEntries, scopeKeys, targetLang);
    const nonce = this.sessionNonce;

    try {
      const res = await getBrowserApi().sendMessage<TranslateResponseMessage>({
        type: 'TRANSLATE_REQUEST',
        text: sourceDraft,
        targetLang,
        ...(activeGlossary.length > 0 ? { glossary: activeGlossary } : {}),
      } satisfies TranslateRequestMessage);

      if (nonce !== this.sessionNonce || !inputEl.isConnected) return;

      if (!res || !res.ok || !res.translatedText.trim()) {
        this.inputOverlayStatus = 'error';
        this.inputErrorMessage = res && !res.ok ? res.error : t('input_failed');
        this.refreshInputOverlay();
        return;
      }

      const nextText = res.translatedText.trim();
      this.isWritingCompose = true;
      try {
        await writeComposeTextSafely(inputEl, nextText);
      } finally {
        this.isWritingCompose = false;
      }
      if (nonce !== this.sessionNonce || !inputEl.isConnected) return;
      this.lastInputSession = {
        inputEl,
        originalDraft: sourceDraft,
        translatedDraft: readComposeText(inputEl) || nextText,
        targetLang,
      };
      this.inputOverlayStatus = 'done';
      this.inputErrorMessage = undefined;
      this.refreshInputOverlay();
    } catch {
      if (nonce !== this.sessionNonce || !inputEl.isConnected) return;
      this.inputOverlayStatus = 'error';
      this.inputErrorMessage = t('input_network_err');
      this.refreshInputOverlay();
    }
  }

  private async undoInputTranslation(): Promise<void> {
    if (!this.lastInputSession) return;
    const { inputEl, originalDraft } = this.lastInputSession;
    this.lastInputSession = null;
    this.inputOverlayStatus = 'idle';
    this.inputErrorMessage = undefined;
    if (inputEl.isConnected) {
      this.isWritingCompose = true;
      try {
        await writeComposeTextSafely(inputEl, originalDraft);
      } finally {
        this.isWritingCompose = false;
      }
      this.inputComposeFocused = true;
    }
    this.refreshInputOverlay();
  }

  async cycleActiveChatLanguage(): Promise<void> {
    const [q0, q1] = normalizeQuickLangs(this.settings.quickLangs);
    const order: TargetLang[] = ['off', q0, q1];
    const current = this.getEffectiveTargetLang();
    const idx = order.indexOf(current);
    const next = idx >= 0 ? (order[(idx + 1) % order.length] ?? 'off') : 'off';
    await this.updateActiveChatLanguage(next);
  }

  getActiveChatState(): ActiveChatState {
    const openKey = this.isChatPanelOpen() ? this.activeChatKey : null;
    return {
      supported: true,
      client: this.adapter.id,
      siteId: this.adapter.siteId,
      mode: 'chat',
      chatKey: openKey,
      ruleKey: openKey ? this.getActiveRuleKey() : null,
      isCommentSection: this.inCommentSection,
      title: openKey ? (this.activeChatTitle || openKey) : t('popup_nochat_heading'),
      targetLang: this.getEffectiveTargetLang(),
      quickLangs: normalizeQuickLangs(this.settings.quickLangs),
      uiLocale: resolveUiLocale(this.settings.uiLocale),
      sourceFilter: this.getEffectiveSourceFilter(),
      globalEnabled: this.isSiteEnabled(),
      translatedCount: this.translatedCount,
    };
  }

  private registerRuntimeMessages(): void {
    const g = globalThis as unknown as { browser?: typeof chrome; chrome?: typeof chrome };
    const api = g.browser ?? g.chrome;
    if (!api?.runtime?.onMessage) return;

    api.runtime.onMessage.addListener((rawMessage: unknown, _sender, sendResponse) => {
      const msg = rawMessage as RuntimeMessage | null;
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'GET_ACTIVE_CHAT_STATE') {
        sendResponse(this.getActiveChatState());
        return false;
      }

      if (msg.type === 'CYCLE_CHAT_LANGUAGE') {
        void this.cycleActiveChatLanguage().then(() => sendResponse({ ok: true }));
        return true;
      }

      if (msg.type === 'CLEAR_CACHE') {
        this.aiBridge.clear();
        void this.cache.clear().then(() => sendResponse({ ok: true }));
        return true;
      }

      if (msg.type === 'TRANSLATE_INPUT_BOX') {
        const now = Date.now();
        if (now - this.lastComposeTriggerAt < 250) {
          sendResponse({ ok: true });
          return false;
        }
        this.lastComposeTriggerAt = now;
        void this.translateActiveInputBox(msg.targetLang).then(() => sendResponse({ ok: true }));
        return true;
      }

      if (msg.type === 'RUN_SMART_CATCHUP') {
        void this.runSmartCatchup().then(() => sendResponse({ ok: true }));
        return true;
      }

      return false;
    });
  }

  destroy(): void {
    this.destroyed = true;
    this.sessionNonce++;
    this.sidebarNonce++;
    this.catchupNonce++;
    this.catchupSnapshot = null;
    this.activeTranslations = 0;
    this.activeAutoOffer = null;
    if (this.scanTimer !== null) window.clearTimeout(this.scanTimer);
    if (this.sidebarScanTimer !== null) window.clearTimeout(this.sidebarScanTimer);
    if (this.chromeScanTimer !== null) window.clearTimeout(this.chromeScanTimer);
    if (this.switchSettleTimer !== null) window.clearTimeout(this.switchSettleTimer);
    if (this.switchRecheckTimer !== null) window.clearTimeout(this.switchRecheckTimer);
    if (this.inputFocusOutTimer !== null) window.clearTimeout(this.inputFocusOutTimer);
    if (this.inputKeyRefreshTimer !== null) window.clearTimeout(this.inputKeyRefreshTimer);
    if (this.avatarFlushTimer !== null) window.clearTimeout(this.avatarFlushTimer);
    this.pendingAvatarBatch = {};
    this.composeObserver.disconnect();
    this.listObserver?.disconnect();
    this.chatsContainerObserver?.disconnect();
    this.observedChatsContainer = null;
    this.sidebarObserver?.disconnect();
    this.observedSidebarEl = null;
    this.rootObserver?.disconnect();
    this.themeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.activeHeaderTitleEl = null;
    this.activePinnedEl = null;
    this.lastSettledPeerId = null;
    this.lastInputSession = null;
    this.unsubStorage?.();
    this.unsubPillLayout?.();
    window.removeEventListener('hashchange', this.boundRouteCheck);
    window.removeEventListener('popstate', this.boundRouteCheck);
    window.removeEventListener('resize', this.boundResize);
    document.removeEventListener('focusin', this.boundFocusIn, true);
    document.removeEventListener('focusout', this.boundFocusOut, true);
    document.removeEventListener('input', this.boundInputChange, true);
    window.removeEventListener('keydown', this.boundKeyDown, true);
    this.popover.destroy();
    this.pill.destroy();
    this.catchupPanel.destroy();
    this.inputOverlay.destroy();
    restoreAllMessages(document);
  }
}

function bootstrap(): void {
  const adapter = resolveSiteAdapter();
  if (!adapter) return;
  if (adapter.siteId === 'x' || adapter.siteId === 'threads' || adapter.siteId === 'github') {
    const feedController = new XFeedController(adapter as FeedSiteAdapter);
    void feedController.start();
    return;
  }
  const controller = new TeleGlossController(adapter);
  void controller.start();
}

// Avoid auto-bootstrapping during Vitest imports.
if (typeof window !== 'undefined' && resolveSiteAdapter()) {
  bootstrap();
}
