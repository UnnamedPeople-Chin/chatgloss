import { getBrowserApi, isExtensionContextInvalidatedError } from '../shared/browser-api';
import { getAppVersion } from '../shared/changelog';
import { computeGlossarySignature, resolveActiveGlossary } from '../shared/glossary';
import { hashText } from '../shared/hash';
import { getActiveUiLocale, resolveUiLocale, setActiveUiLocale, t } from '../shared/i18n';
import { normalizeActiveTargetLang, normalizeLangBase, normalizeQuickLangs } from '../shared/languages';
import {
  clearSitePillLayout,
  getCacheEpoch,
  getGlobalSettings,
  getGlossaryEntries,
  getSitePillLayout,
  onExtensionSettingsChanged,
  onPillLayoutChanged,
  saveGlobalSettings,
  saveSitePillLayout,
} from '../shared/storage';
import {
  DEFAULT_GLOBAL_SETTINGS,
  type ActiveChatState,
  type ActiveTargetLang,
  type AiAssistResponseMessage,
  type GlobalSettings,
  type GlossaryEntry,
  type RuntimeMessage,
  type SitePillLayout,
  type TargetLang,
  type TranslateRequestMessage,
  type TranslateResponseMessage,
} from '../shared/types';
import { cloneSanitizedOriginal, extractCleanMessageText } from './adapters/sanitize';
import type { ExtractedFeedItem, FeedSiteAdapter } from './adapters/types';
import { applyAiTextToRecord, ContentAiBridge } from './ai-helper';
import { makeCacheKey, packSegments, TranslationCache, unpackSegments } from './cache';
import { CatchupPanel } from './catchup-panel';
import { FloatingChatPill } from './chat-pill';
import {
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
} from './segments';

const X_SCAN_THROTTLE_MS = 65;

export class XFeedController {
  private settings: GlobalSettings = { ...DEFAULT_GLOBAL_SETTINGS };
  private glossaryEntries: GlossaryEntry[] = [];
  private glossarySig = '';
  private readonly cache = new TranslationCache();
  private readonly aiBridge = new ContentAiBridge();
  private readonly popover: OriginalHoverPopover;
  private readonly pill: FloatingChatPill;
  private readonly catchupPanel: CatchupPanel;
  private readonly inputOverlay: InputTranslatorOverlay;

  private sessionNonce = 0;
  private translatedCount = 0;
  private activeTranslations = 0;
  private rootObserver: MutationObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private scanTimer: number | null = null;
  private settleTimers: number[] = [];
  private lastHref = '';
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
  private unsubStorage: (() => void) | null = null;
  private unsubPillLayout: (() => void) | null = null;
  private pillLayout: SitePillLayout | null = null;
  private settingsChain: Promise<void> = Promise.resolve();

  private readonly recordsByContainer = new WeakMap<HTMLElement, TranslatedRecord>();
  private readonly inFlightByContainer = new WeakMap<HTMLElement, string>();
  private failedSigByContainer = new WeakMap<HTMLElement, string>();
  private readonly observedTexts = new WeakSet<HTMLElement>();
  private readonly observedItemMap = new WeakMap<HTMLElement, ExtractedFeedItem>();
  private readonly inlineButtonsByContainer = new WeakMap<HTMLElement, HTMLElement>();
  private markdownManualButtons = new WeakMap<HTMLElement, HTMLElement>();

  private readonly inputTargetLangByRoute = new Map<string, string>();
  private currentInputTargetLang = 'en';
  private inputComposeFocused = false;
  private isWritingCompose = false;
  private inputOverlayStatus: 'idle' | 'loading' | 'done' | 'error' = 'idle';
  private inputErrorMessage: string | undefined;
  private lastInputSession: {
    inputEl: HTMLElement;
    originalDraft: string;
    translatedDraft: string;
    targetLang: string;
  } | null = null;
  private lastComposeTriggerAt = 0;
  private inputFocusOutTimer: number | null = null;
  private inputKeyRefreshTimer: number | null = null;
  private readonly composeObserver = new ComposeTextObserver(() => {
    if (!this.isWritingCompose && !this.destroyed) {
      this.refreshInputOverlay();
    }
  });

  private lastFoundCount = 0;
  private lastTierCounts: [number, number, number] = [0, 0, 0];

  private readonly boundResize = (): void => {
    this.syncPill();
    if (this.catchupPanel.isOpen()) {
      this.catchupPanel.reposition(this.pill.getAnchorForCatchup());
    }
    this.refreshInputOverlay();
  };

  private readonly boundPopState = (): void => {
    this.handleRouteCheck();
  };

  private readonly boundDetailsToggle = (): void => {
    this.scheduleScan(false);
  };

  private readonly boundScroll = (ev?: Event): void => {
    const target = ev?.target;
    if (target instanceof Element && target.closest('[data-tgtr-owned="true"], [contenteditable="true"]')) {
      return;
    }
    this.scheduleScan(false);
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
      if (!composeEl || !draft || !this.isSiteActive()) return;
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

  constructor(private readonly adapter: FeedSiteAdapter) {
    this.popover = new OriginalHoverPopover({
      getHoverDelayMs: () => this.settings.hoverDelayMs,
      isDarkTheme: () => this.adapter.isDarkTheme(),
      onTogglePeekOriginal: (rec) => this.togglePeekOriginal(rec),
      onAiAssist: (rec, mode) =>
        this.aiBridge.requestMessageAssist(
          rec,
          mode,
          resolveActiveGlossary(this.glossaryEntries, [this.adapter.feedKey], rec.targetLang),
        ),
      onApplyAiTranslation: (rec, nextText) => {
        applyAiTextToRecord(rec, nextText, {
          onAttachHoverTrigger: (c, b, r, s) => this.popover.attachTrigger(c, b, r, s),
          onTogglePeekOriginal: (r) => this.togglePeekOriginal(r),
        });
      },
      onOpenAiSettings: () => this.aiBridge.openAiSettings(),
    });

    this.pill = new FloatingChatPill(
      (lang) => {
        void this.setFeedTargetLang(lang);
      },
      undefined,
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
        this.lastComposeTriggerAt = Date.now();
        void this.translateActiveInputBox(targetLang);
      },
      onChangeTargetLang: (targetLang) => {
        const norm = normalizeInputTargetCode(targetLang);
        this.inputTargetLangByRoute.set(this.getInputRouteKey(), norm);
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

  private isSiteActive(): boolean {
    return this.settings.enabled && this.settings.enabledSites?.[this.adapter.siteId] !== false;
  }

  private isFeedEnabled(): boolean {
    if (this.adapter.siteId === 'github') return this.settings.githubFeedEnabled === true;
    if (this.adapter.siteId === 'threads') return this.settings.threadsFeedEnabled === true;
    return this.settings.xFeedEnabled === true;
  }

  private getFeedTargetLangSetting(): ActiveTargetLang {
    const raw =
      this.adapter.siteId === 'github'
        ? this.settings.githubFeedTargetLang
        : this.adapter.siteId === 'threads'
          ? this.settings.threadsFeedTargetLang
          : this.settings.xFeedTargetLang;
    return normalizeActiveTargetLang(raw, 'en');
  }

  private getInputRouteKey(): string {
    return (typeof window !== 'undefined' && window.location?.pathname) || '/';
  }

  private getFeedAutoMode() {
    if (this.adapter.siteId === 'github') {
      return this.settings.githubFeedAutoMode ?? 'all-foreign';
    }
    const raw =
      this.adapter.siteId === 'threads'
        ? this.settings.threadsFeedAutoMode
        : this.settings.xFeedAutoMode;
    return raw ?? 'all-foreign';
  }

  private getEffectiveFeedLang(): TargetLang {
    if (!this.isSiteActive() || !this.isFeedEnabled()) return 'off';
    return this.getFeedTargetLangSetting();
  }

  private syncSurfaceThemeAttr(): void {
    document.documentElement?.setAttribute(
      'data-tgtr-surface-theme',
      this.adapter.isDarkTheme() ? 'dark' : 'light',
    );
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

    window.addEventListener('popstate', this.boundPopState);
    document.addEventListener('turbo:load', this.boundPopState);
    document.addEventListener('turbo:render', this.boundPopState);
    document.addEventListener('toggle', this.boundDetailsToggle, true);
    document.addEventListener('scroll', this.boundScroll, { capture: true, passive: true });
    window.addEventListener('resize', this.boundResize);
    document.addEventListener('focusin', this.boundFocusIn, true);
    document.addEventListener('focusout', this.boundFocusOut, true);
    document.addEventListener('input', this.boundInputChange, true);
    window.addEventListener('keydown', this.boundKeyDown, true);

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target as HTMLElement;
            let matched: ExtractedFeedItem | undefined;
            if (this.adapter.siteId === 'github') {
              matched =
                (el.isConnected ? this.observedItemMap.get(el) : undefined) ??
                this.adapter.extractFeedItems(el)[0];
            } else {
              const scope =
                el.closest(
                  'article, [role="article"], [data-pressable-container="true"], [role="row"], [role="gridcell"], [data-testid="messageEntry"]',
                ) ?? el;
              const items = this.adapter.extractFeedItems(scope);
              matched =
                items.find((i) => i.textContainer === el) ??
                items[0] ??
                (el.isConnected ? this.observedItemMap.get(el) : undefined);
            }
            if (matched) void this.processTweet(matched);
          }
        },
        { root: null, rootMargin: '500px 0px', threshold: 0.01 },
      );
    }

    this.rootObserver = new MutationObserver((mutations) => {
      if (window.location.href !== this.lastHref) {
        this.handleRouteCheck();
      }
      const hasExternalChange = mutations.some((m) => {
        if (m.type === 'characterData' && isOwnTextMutation(m.target)) return false;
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
        if (this.adapter.siteId === 'github' && this.getEffectiveFeedLang() === 'off') {
          this.syncPill();
        }
        this.scheduleScan(false);
        if (!this.isWritingCompose && (this.inputComposeFocused || this.inputOverlayStatus !== 'idle')) {
          this.refreshInputOverlay();
        }
      }
    });

    this.rootObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    this.syncPill();
    this.scheduleScan(true);
    this.scheduleSettleScans();
  }

  private clearSettleScans(): void {
    for (const id of this.settleTimers) {
      window.clearTimeout(id);
    }
    this.settleTimers = [];
  }

  private scheduleSettleScans(): void {
    this.clearSettleScans();
    if (this.destroyed || this.getEffectiveFeedLang() === 'off') return;
    const nonce = this.sessionNonce;
    for (const delay of [350, 1200]) {
      const id = window.setTimeout(() => {
        if (this.destroyed || nonce !== this.sessionNonce) return;
        this.syncPill();
        this.scheduleScan(true);
      }, delay);
      this.settleTimers.push(id);
    }
  }

  private handleRouteCheck(): void {
    if (window.location.href === this.lastHref) return;
    this.lastHref = window.location.href;
    this.catchupNonce++;
    this.catchupSnapshot = null;
    this.lastInputSession = null;
    this.inputOverlayStatus = 'idle';
    this.inputErrorMessage = undefined;
    this.inputComposeFocused = false;
    this.catchupPanel.update({ open: false, dark: this.adapter.isDarkTheme() });
    this.syncPill();
    this.refreshInputOverlay();
    this.scheduleScan(true);
    this.scheduleSettleScans();
  }

  private async reloadSettings(): Promise<void> {
    const [settings, glossary, epoch, pillLayout] = await Promise.all([
      getGlobalSettings(),
      getGlossaryEntries(),
      getCacheEpoch(),
      getSitePillLayout(this.adapter.siteId),
    ]);
    this.settings = settings;
    setActiveUiLocale(resolveUiLocale(settings.uiLocale));
    this.glossaryEntries = glossary;
    this.glossarySig = computeGlossarySignature(glossary);
    this.cache.setEpoch(epoch);
    this.pillLayout = pillLayout;
  }

  private async handleSettingsChanged(): Promise<void> {
    const prevLang = this.getEffectiveFeedLang();
    const prevAutoMode = this.getFeedAutoMode();
    const prevMode = this.settings.displayMode;
    const prevProvider = this.settings.provider;
    const prevGlossarySig = this.glossarySig;
    const prevLocale = getActiveUiLocale();

    await this.reloadSettings();
    const nextLocale = getActiveUiLocale();
    if (prevLocale !== nextLocale) {
      document.querySelectorAll<HTMLButtonElement>('.tgtr-x-translate-btn').forEach((btn) => {
        btn.textContent = t('inline_translate_btn');
      });
    }
    this.syncSurfaceThemeAttr();
    this.syncPill();
    this.refreshInputOverlay();

    const nextLang = this.getEffectiveFeedLang();
    if (
      nextLang === 'off' ||
      prevLang !== nextLang ||
      prevAutoMode !== this.getFeedAutoMode() ||
      prevMode !== this.settings.displayMode ||
      prevProvider !== this.settings.provider ||
      prevGlossarySig !== this.glossarySig
    ) {
      this.sessionNonce++;
      this.activeTranslations = 0;
      this.translatedCount = 0;
      this.failedSigByContainer = new WeakMap();
      this.markdownManualButtons = new WeakMap();
      this.popover.hideImmediate();
      restoreAllMessages(document);
      if (nextLang !== 'off') {
        this.scheduleScan(true);
        this.scheduleSettleScans();
      }
    }
  }

  private syncDiagAttr(): void {
    const [t1, t2, t3] = this.lastTierCounts;
    const mode = this.getFeedAutoMode();
    const lang = this.getEffectiveFeedLang();
    document.documentElement?.setAttribute(
      'data-chatgloss-diag',
      `v=${getAppVersion()} site=${this.adapter.siteId} mode=${mode} lang=${lang} found=${this.lastFoundCount} t=${t1}/${t2}/${t3} ok=${this.translatedCount}`,
    );
  }

  private getDisplayTitle(): string {
    return this.adapter.getActiveChatTitle?.() || this.adapter.feedTitle;
  }

  private syncPill(): void {
    this.syncSurfaceThemeAttr();
    this.syncDiagAttr();
    const surfaceReady =
      this.translatedCount > 0 ||
      (this.adapter.shouldShowFloatingPill ? this.adapter.shouldShowFloatingPill() : true);
    const show = Boolean(this.isSiteActive() && this.settings.showFloatingPill && surfaceReady);
    const activeTitle = this.getDisplayTitle();
    const title =
      this.translatedCount > 0
        ? t('pill_title_translated', { title: activeTitle, count: this.translatedCount })
        : activeTitle;
    this.pill.update({
      visible: show,
      dark: this.adapter.isDarkTheme(),
      targetLang: this.getEffectiveFeedLang(),
      quickLangs: this.settings.quickLangs,
      chatTitle: title,
      brandLabel: this.adapter.feedBrandLabel,
      showCatchup: show,
      translating: this.activeTranslations > 0,
      rightOffsetPx: 18,
      siteId: this.adapter.siteId,
      layout: this.pillLayout,
    });
  }

  private adjustActiveTranslations(delta: 1 | -1): void {
    const prev = this.activeTranslations > 0;
    this.activeTranslations = Math.max(0, this.activeTranslations + delta);
    if (prev !== (this.activeTranslations > 0)) {
      this.syncPill();
    }
  }

  async setFeedTargetLang(lang: TargetLang): Promise<void> {
    let patch: Partial<GlobalSettings>;
    if (this.adapter.siteId === 'github') {
      patch =
        lang === 'off'
          ? { githubFeedEnabled: false }
          : { githubFeedEnabled: true, githubFeedTargetLang: lang };
    } else if (this.adapter.siteId === 'threads') {
      patch =
        lang === 'off'
          ? { threadsFeedEnabled: false }
          : { threadsFeedEnabled: true, threadsFeedTargetLang: lang };
    } else {
      patch =
        lang === 'off'
          ? { xFeedEnabled: false }
          : { xFeedEnabled: true, xFeedTargetLang: lang };
    }
    this.settings = { ...this.settings, ...patch };
    this.sessionNonce++;
    this.activeTranslations = 0;
    this.translatedCount = 0;
    this.failedSigByContainer = new WeakMap();
    this.markdownManualButtons = new WeakMap();
    this.popover.hideImmediate();
    restoreAllMessages(document);
    this.syncPill();
    if (lang !== 'off' && this.isSiteActive()) {
      this.scheduleScan(true);
      this.scheduleSettleScans();
    }
    await saveGlobalSettings(patch);
  }

  private handleContextInvalidated(): void {
    if (this.contextInvalidated) return;
    this.contextInvalidated = true;
    if (this.scanTimer !== null) {
      window.clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
    this.clearSettleScans();
    this.rootObserver?.disconnect();
    this.intersectionObserver?.disconnect();
  }

  private scheduleScan(forceImmediate: boolean): void {
    if (this.contextInvalidated || this.getEffectiveFeedLang() === 'off') return;
    if (forceImmediate) {
      if (this.scanTimer !== null) {
        window.clearTimeout(this.scanTimer);
        this.scanTimer = null;
      }
      this.scanFeed();
      return;
    }
    if (this.scanTimer !== null) return;
    this.scanTimer = window.setTimeout(() => {
      this.scanTimer = null;
      this.scanFeed();
    }, X_SCAN_THROTTLE_MS);
  }

  private collectActiveTweetItems(): ExtractedFeedItem[] {
    const primary = this.adapter.getMessageListContainer() ?? document;
    const combined: ExtractedFeedItem[] = [];
    const seen = new Set<HTMLElement>();
    const roots: ParentNode[] = [primary];
    document.querySelectorAll<HTMLElement>('[role="dialog"]').forEach((dialog) => {
      roots.push(dialog);
    });
    for (const root of roots) {
      for (const item of this.adapter.extractFeedItems(root)) {
        if (seen.has(item.textContainer)) continue;
        seen.add(item.textContainer);
        combined.push(item);
      }
    }
    if (combined.length === 0 && primary !== document.body && document.body) {
      for (const item of this.adapter.extractFeedItems(document.body)) {
        if (seen.has(item.textContainer)) continue;
        seen.add(item.textContainer);
        combined.push(item);
      }
    }
    const tiers: [number, number, number] = [0, 0, 0];
    for (const item of combined) {
      if (item.tier === 1) tiers[0]++;
      else if (item.tier === 2) tiers[1]++;
      else if (item.tier === 3) tiers[2]++;
    }
    this.lastFoundCount = combined.length;
    this.lastTierCounts = tiers;
    this.syncDiagAttr();
    return combined;
  }

  private scanFeed(): void {
    if (this.contextInvalidated) return;
    if (this.getEffectiveFeedLang() === 'off') {
      this.syncDiagAttr();
      return;
    }
    const items = this.collectActiveTweetItems();
    if (this.adapter.siteId === 'github') {
      this.syncPill();
    }
    const vh = window.innerHeight || 900;

    for (const item of items) {
      this.observedItemMap.set(item.textContainer, item);
      if (this.intersectionObserver) {
        if (!this.observedTexts.has(item.textContainer)) {
          this.observedTexts.add(item.textContainer);
          this.intersectionObserver.observe(item.textContainer);
        }
        const rect = item.textContainer.getBoundingClientRect();
        const nearViewport = rect.width === 0 || (rect.bottom >= -500 && rect.top <= vh + 500);
        if (nearViewport) {
          void this.processTweet(item);
        }
      } else {
        void this.processTweet(item);
      }
    }
  }

  private removeInlineButton(container: HTMLElement): void {
    const existing = this.inlineButtonsByContainer.get(container);
    if (existing) {
      existing.remove();
      this.inlineButtonsByContainer.delete(container);
    }
    const sibling = container.nextElementSibling;
    if (sibling?.getAttribute('data-tgtr-owned') === 'true' && sibling.classList.contains('tgtr-x-translate-wrap')) {
      sibling.remove();
    }
    for (let i = container.children.length - 1; i >= 0; i--) {
      const child = container.children[i];
      if (child?.getAttribute('data-tgtr-owned') === 'true' && child.classList.contains('tgtr-x-translate-wrap')) {
        child.remove();
      }
    }
  }

  private attachMarkdownManualButton(container: HTMLElement): void {
    const prev = this.markdownManualButtons.get(container);
    if (prev?.isConnected) return;

    const wrap = document.createElement('div');
    wrap.className = 'tgtr-x-translate-wrap tgtr-gh-manual-bar';
    wrap.setAttribute('data-tgtr-owned', 'true');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tgtr-x-translate-btn';
    btn.textContent = t('inline_translate_btn');
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      wrap.remove();
      this.markdownManualButtons.delete(container);
      const items = this.adapter.extractFeedItems(container);
      for (const item of items) {
        void this.translateTweetItem(item, true);
      }
    });

    wrap.appendChild(btn);
    if (container.matches('.markdown-body')) {
      container.insertAdjacentElement('afterbegin', wrap);
    } else {
      const titleChild = container.querySelector('.js-issue-title, [data-testid="issue-title"], .markdown-title');
      if (titleChild && titleChild !== container) {
        titleChild.insertAdjacentElement('beforebegin', wrap);
      } else {
        container.insertAdjacentElement('beforebegin', wrap);
      }
    }
    this.markdownManualButtons.set(container, wrap);
  }

  private attachInlineTranslateButton(item: ExtractedFeedItem): void {
    const { textContainer } = item;
    if (this.inlineButtonsByContainer.has(textContainer)) {
      const prev = this.inlineButtonsByContainer.get(textContainer);
      if (prev?.isConnected) return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'tgtr-x-translate-wrap';
    wrap.setAttribute('data-tgtr-owned', 'true');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tgtr-x-translate-btn';
    btn.textContent = t('inline_translate_btn');
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.removeInlineButton(textContainer);
      void this.translateTweetItem(item, true);
    });

    wrap.appendChild(btn);
    if (/^(?:TD|TH|LI|DT|DD|SUMMARY|FIGCAPTION)$/.test(textContainer.tagName)) {
      if (textContainer.tagName === 'LI') {
        let inserted = false;
        for (let i = 0; i < textContainer.children.length; i++) {
          const child = textContainer.children[i];
          if (child?.matches('ul, ol, pre, .highlight, .snippet-clipboard-content, table, blockquote, details, .markdown-alert')) {
            textContainer.insertBefore(wrap, child);
            inserted = true;
            break;
          }
        }
        if (!inserted) textContainer.appendChild(wrap);
      } else {
        textContainer.appendChild(wrap);
      }
    } else {
      textContainer.insertAdjacentElement('afterend', wrap);
    }
    this.inlineButtonsByContainer.set(textContainer, wrap);
  }

  private async processTweet(item: ExtractedFeedItem): Promise<void> {
    if (this.contextInvalidated) return;
    if (item.textContainer.closest('[data-tgtr-owned="true"]')) return;
    const targetLang = this.getEffectiveFeedLang();
    if (targetLang === 'off') return;

    const existingRecord = this.recordsByContainer.get(item.textContainer);
    if (existingRecord && isRecordIntact(existingRecord) && existingRecord.targetLang === targetLang) {
      return;
    }

    const isNonLatin = hasNonLatinScript(item.plainText);
    const tweetBase = normalizeLangBase(item.tweetLang);
    const targetBase = normalizeLangBase(targetLang);
    if (tweetBase && targetBase && tweetBase === targetBase) {
      this.removeInlineButton(item.textContainer);
      return;
    }

    if (
      targetLang === 'id' &&
      !isNonLatin &&
      this.settings.antiIndoBakuGuard &&
      isLikelyIndonesianLatin(item.plainText)
    ) {
      this.removeInlineButton(item.textContainer);
      return;
    }

    const decision = shouldTranslateText(
      item.plainText,
      targetLang,
      'auto',
      this.settings.antiIndoBakuGuard,
    );
    if (!decision.shouldTranslate) {
      this.removeInlineButton(item.textContainer);
      return;
    }

    const autoMode = this.getFeedAutoMode();

    if (this.adapter.siteId === 'github') {
      if (autoMode === 'non-latin' && !isNonLatin) {
        this.removeInlineButton(item.textContainer);
        return;
      }
      if (autoMode === 'manual') {
        this.attachMarkdownManualButton(item.bubbleElement);
        return;
      }
    } else if (autoMode === 'manual' || (autoMode === 'non-latin' && !isNonLatin)) {
      this.attachInlineTranslateButton(item);
      return;
    }

    this.removeInlineButton(item.textContainer);
    await this.translateTweetItem(item, false);
  }

  async translateTweetItem(item: ExtractedFeedItem, forceRetry = false): Promise<void> {
    if (this.contextInvalidated) return;
    if (item.textContainer.closest('[data-tgtr-owned="true"]')) return;
    const targetLang = this.getEffectiveFeedLang();
    if (targetLang === 'off') return;
    const { textContainer } = item;
    const existingRecord = this.recordsByContainer.get(textContainer);
    if (!forceRetry && existingRecord && isRecordIntact(existingRecord) && existingRecord.targetLang === targetLang) {
      return;
    }
    if (existingRecord) {
      clearOwnedStateOnly(textContainer);
      this.recordsByContainer.delete(textContainer);
    }

    const originalPlainText = extractCleanMessageText(textContainer, item.preserveMetaSelector);
    if (!originalPlainText) return;
    const segments = collectTranslatableSegments(textContainer, item.preserveMetaSelector);
    if (segments.length === 0) return;

    const activeGlossary = resolveActiveGlossary(this.glossaryEntries, [this.adapter.feedKey], targetLang);
    const glossarySig = computeGlossarySignature(activeGlossary);
    const encodedText = encodeSegmentsForTranslation(segments);
    const hash = hashText(encodedText);
    const sig = `${this.settings.provider}:${targetLang}:${glossarySig}:${this.settings.displayMode}:${hash}`;
    if (!forceRetry && this.inFlightByContainer.get(textContainer) === sig) return;
    if (!forceRetry && this.failedSigByContainer.get(textContainer) === sig) return;
    if (forceRetry) {
      this.failedSigByContainer.delete(textContainer);
    }

    const originalFragment = cloneSanitizedOriginal(textContainer, item.preserveMetaSelector);
    const nonce = this.sessionNonce;
    const cacheText = segmentsCacheText(segments);
    const cacheKey = makeCacheKey(this.settings.provider, targetLang, cacheText, segments.length, glossarySig);

    const applyDecoded = (decoded: string[], detectedSourceLang: string) => {
      if (!textContainer.isConnected) return;
      if (extractCleanMessageText(textContainer, item.preserveMetaSelector) !== originalPlainText) return;
      const joined = joinTranslatedSegments(segments, decoded);
      if (
        !shouldApplyTranslation(
          originalPlainText,
          joined,
          detectedSourceLang,
          targetLang,
          this.settings.antiIndoBakuGuard,
        )
      ) {
        restoreMessage(textContainer);
        return;
      }
      segments.forEach((seg, i) => {
        seg.translatedValue = applyTranslatedSegmentValue(seg, decoded[i] ?? seg.core);
      });
      const rec: TranslatedRecord = {
        message: item,
        hash,
        targetLang,
        translatedText: joined,
        detectedSourceLang,
        displayMode: this.settings.displayMode,
        peekingOriginal: false,
        segments,
        originalFragment,
        originalPlainText,
      };
      this.recordsByContainer.set(textContainer, rec);
      if (!existingRecord) this.translatedCount++;
      this.removeInlineButton(textContainer);
      renderTranslatedState(rec, {
        onAttachHoverTrigger: (c, b, r, s) => this.popover.attachTrigger(c, b, r, s),
        onTogglePeekOriginal: (r) => this.togglePeekOriginal(r),
      });
      this.syncPill();
    };

    this.inFlightByContainer.set(textContainer, sig);
    let countedActive = false;

    try {
      const cached = !forceRetry ? await this.cache.get(cacheKey) : null;
      if (nonce !== this.sessionNonce || !textContainer.isConnected) return;

      if (cached) {
        const cachedDecoded = unpackSegments(cached.translatedText, segments.length);
        if (cachedDecoded) {
          this.failedSigByContainer.delete(textContainer);
          applyDecoded(cachedDecoded, cached.detectedSourceLang);
          return;
        }
      }

      renderLoadingState(textContainer, hash);
      countedActive = true;
      this.adjustActiveTranslations(1);

      const req: TranslateRequestMessage = {
        type: 'TRANSLATE_REQUEST',
        text: encodedText,
        targetLang,
        ...(activeGlossary.length > 0 ? { glossary: activeGlossary } : {}),
      };
      const res = await getBrowserApi().sendMessage<TranslateResponseMessage>(req);
      if (nonce !== this.sessionNonce || !textContainer.isConnected) return;

      if (!res || !res.ok) {
        this.failedSigByContainer.set(textContainer, sig);
        renderErrorState(
          textContainer,
          hash,
          res?.error ?? t('replacer_failed'),
          () => void this.translateTweetItem(item, true),
        );
        return;
      }

      const partial = decodeSegmentsPartially(res.translatedText, segments);
      let incomplete = Boolean(res.incomplete);
      const missing = segments.filter((_, i) => partial[i] === undefined);
      if (missing.some((seg) => seg.inline)) {
        const retry = await getBrowserApi().sendMessage<TranslateResponseMessage>({
          ...req,
          text: encodeSegmentsForTranslation(missing, true),
        });
        if (nonce !== this.sessionNonce || !textContainer.isConnected) return;
        if (retry?.ok) incomplete ||= Boolean(retry.incomplete);
        const pieces = retry?.ok ? decodeTranslatedSegments(retry.translatedText, missing.length) : null;
        if (pieces) fillFromFlatTranslation(segments, partial, missing, pieces);
      }
      const decoded = partial.every((v) => v !== undefined) ? (partial as string[]) : null;
      if (!decoded) {
        this.failedSigByContainer.set(textContainer, sig);
        renderErrorState(
          textContainer,
          hash,
          t('replacer_failed'),
          () => void this.translateTweetItem(item, true),
        );
        return;
      }

      this.failedSigByContainer.delete(textContainer);
      if (!incomplete) {
        await this.cache.set({
          key: cacheKey,
          translatedText: packSegments(decoded),
          detectedSourceLang: res.detectedSourceLang,
          provider: res.provider,
        });
      }
      applyDecoded(decoded, res.detectedSourceLang);
    } catch (err) {
      if (nonce !== this.sessionNonce || !textContainer.isConnected) return;
      if (isExtensionContextInvalidatedError(err)) {
        this.handleContextInvalidated();
        this.failedSigByContainer.set(textContainer, sig);
        renderErrorState(textContainer, hash, t('replacer_ext_reloaded'));
        return;
      }
      this.failedSigByContainer.set(textContainer, sig);
      renderErrorState(
        textContainer,
        hash,
        t('input_network_err'),
        () => void this.translateTweetItem(item, true),
      );
    } finally {
      if (countedActive && nonce === this.sessionNonce) {
        this.adjustActiveTranslations(-1);
      }
      if (this.inFlightByContainer.get(textContainer) === sig) {
        this.inFlightByContainer.delete(textContainer);
      }
    }
  }

  private togglePeekOriginal(record: TranslatedRecord): void {
    record.peekingOriginal = !record.peekingOriginal;
    renderTranslatedState(record, {
      onAttachHoverTrigger: (c, b, r, s) => this.popover.attachTrigger(c, b, r, s),
      onTogglePeekOriginal: (r) => this.togglePeekOriginal(r),
    });
  }

  async runSmartCatchup(opts?: {
    lang?: ActiveTargetLang;
    forceRefresh?: boolean;
  }): Promise<void> {
    if (!this.isSiteActive()) return;
    const dark = this.adapter.isDarkTheme();
    const anchor = this.pill.getAnchorForCatchup();

    let outLang: ActiveTargetLang;
    if (opts?.lang) {
      outLang = opts.lang;
      this.catchupLang = opts.lang;
      this.settings = { ...this.settings, catchupTargetLang: opts.lang };
      void saveGlobalSettings({ catchupTargetLang: opts.lang }).catch(() => {});
    } else {
      const active = this.getEffectiveFeedLang();
      outLang =
        active !== 'off'
          ? active
          : normalizeActiveTargetLang(this.settings.catchupTargetLang, 'en');
      this.catchupLang = outLang;
    }

    let texts: string[];
    let feedTitle: string;
    if (opts?.lang && !opts.forceRefresh && this.catchupSnapshot) {
      texts = this.catchupSnapshot.texts;
      feedTitle = this.catchupSnapshot.title;
    } else {
      const tweets = this.collectActiveTweetItems();
      const collected = tweets
        .map((t) => this.recordsByContainer.get(t.textContainer)?.originalPlainText ?? t.plainText)
        .filter(Boolean);
      texts = this.adapter.siteId === 'github' ? collected.slice(0, 60) : collected.slice(-45);
      feedTitle = this.getDisplayTitle();
      const snapKey = `${feedTitle}:${hashText(texts.join('\n'))}`;
      if (!opts?.forceRefresh && this.catchupSnapshot?.key === snapKey) {
        this.catchupSnapshot.title = feedTitle;
      } else {
        this.catchupSnapshot = { key: snapKey, texts, title: feedTitle, results: {} };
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
        rightOffsetPx: 18,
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
      rightOffsetPx: 18,
      anchor,
      messageCount: texts.length,
      loading: true,
    });

    const res = await this.aiBridge.requestCatchup(texts, feedTitle, outLang);
    if (this.destroyed || nonce !== this.catchupNonce) return;
    if (res.ok && this.catchupSnapshot) {
      this.catchupSnapshot.results[outLang] = res;
    }
    this.catchupPanel.update({
      open: true,
      dark,
      targetLang: outLang,
      quickLangs: this.settings.quickLangs,
      rightOffsetPx: 18,
      anchor,
      messageCount: texts.length,
      loading: false,
      result: res,
    });
  }

  private refreshInputOverlay(): void {
    const dark = this.adapter.isDarkTheme();
    if (!this.isSiteActive()) {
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
    if (!composeEl || !focused || !draft) {
      this.inputOverlay.update({
        status: 'hidden',
        dark,
        targetLang: this.currentInputTargetLang,
        anchorEl: null,
      });
      return;
    }

    const remembered = this.inputTargetLangByRoute.get(this.getInputRouteKey());
    let targetLang = remembered;
    if (!targetLang) {
      const detectedReplyTarget = detectDominantOutputLangFromTexts(
        this.adapter.extractFeedItems(document).slice(0, 6).map((t) => t.plainText),
      );
      targetLang = normalizeInputTargetCode(
        detectedReplyTarget ?? (isLikelyIndonesianLatin(draft) ? 'en' : this.currentInputTargetLang),
      );
    }
    this.currentInputTargetLang = targetLang;
    this.inputOverlay.update({
      status: 'ready',
      dark,
      targetLang,
      anchorEl: composeEl,
    });
  }

  async translateActiveInputBox(overrideTargetLang?: string): Promise<void> {
    if (!this.isSiteActive()) return;
    const inputEl = this.adapter.getComposeInputElement?.() ?? this.lastInputSession?.inputEl ?? null;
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

    const remembered = this.inputTargetLangByRoute.get(this.getInputRouteKey());
    const targetLang = normalizeInputTargetCode(
      overrideTargetLang ?? remembered ?? this.currentInputTargetLang,
    );
    if (overrideTargetLang) {
      this.inputTargetLangByRoute.set(this.getInputRouteKey(), targetLang);
    }
    this.currentInputTargetLang = targetLang;
    this.inputOverlayStatus = 'loading';
    this.inputErrorMessage = undefined;
    this.refreshInputOverlay();

    const activeGlossary = resolveActiveGlossary(this.glossaryEntries, [this.adapter.feedKey], targetLang);
    try {
      const res = await getBrowserApi().sendMessage<TranslateResponseMessage>({
        type: 'TRANSLATE_REQUEST',
        text: sourceDraft,
        targetLang,
        ...(activeGlossary.length > 0 ? { glossary: activeGlossary } : {}),
      } satisfies TranslateRequestMessage);

      if (!inputEl.isConnected) return;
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
      if (!inputEl.isConnected) return;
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

  getActiveChatState(): ActiveChatState {
    return {
      supported: true,
      client: this.adapter.id,
      siteId: this.adapter.siteId,
      mode: 'feed',
      xFeedAutoMode: this.getFeedAutoMode(),
      chatKey: this.adapter.feedKey,
      ruleKey: this.adapter.feedKey,
      isCommentSection: false,
      title: this.getDisplayTitle(),
      targetLang: this.getEffectiveFeedLang(),
      quickLangs: normalizeQuickLangs(this.settings.quickLangs),
      uiLocale: resolveUiLocale(this.settings.uiLocale),
      sourceFilter: this.settings.defaultSourceFilter,
      globalEnabled: this.isSiteActive(),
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
        const [q0, q1] = normalizeQuickLangs(this.settings.quickLangs);
        const order: TargetLang[] = ['off', q0, q1];
        const cur = this.getEffectiveFeedLang();
        const idx = order.indexOf(cur);
        const next = idx >= 0 ? (order[(idx + 1) % order.length] ?? 'off') : 'off';
        void this.setFeedTargetLang(next).then(() => sendResponse({ ok: true }));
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
    this.catchupNonce++;
    this.catchupSnapshot = null;
    this.activeTranslations = 0;
    this.clearSettleScans();
    if (this.scanTimer !== null) window.clearTimeout(this.scanTimer);
    if (this.inputFocusOutTimer !== null) window.clearTimeout(this.inputFocusOutTimer);
    if (this.inputKeyRefreshTimer !== null) window.clearTimeout(this.inputKeyRefreshTimer);
    this.composeObserver.disconnect();
    this.rootObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.unsubStorage?.();
    this.unsubPillLayout?.();
    window.removeEventListener('popstate', this.boundPopState);
    document.removeEventListener('turbo:load', this.boundPopState);
    document.removeEventListener('turbo:render', this.boundPopState);
    document.removeEventListener('toggle', this.boundDetailsToggle, true);
    document.removeEventListener('scroll', this.boundScroll, { capture: true });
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

export { XFeedController as SocialFeedController };
