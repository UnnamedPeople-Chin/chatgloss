import { isRtlUiLocale, t } from '../shared/i18n';
import { isRtlLanguage } from '../shared/languages';
import type { AiAssistResponseMessage } from '../shared/types';
import type { TranslatedRecord } from './replacer';

const PORTAL_ID = 'tgtr-hover-portal';
const SVG_NS = 'http://www.w3.org/2000/svg';
const HIDE_GRACE_MS = 180;
const FAST_SWITCH_MS = 60;
const EXIT_MAX_MS = 180;

const POPOVER_CSS = `
:host {
  all: initial;
  font-family: "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

[hidden] {
  display: none !important;
}

.card {
  position: fixed;
  inset: auto;
  margin: 0;
  z-index: 2147483647;
  box-sizing: border-box;
  width: max-content;
  max-width: min(440px, calc(100vw - 24px));
  padding: 12px;
  border-radius: 14px;
  border: 1px solid transparent;
  background: var(--bg);
  color: var(--fg);
  box-shadow: var(--shadow);
  opacity: 0;
  pointer-events: auto;
  display: none;
  transition-property: opacity, transform, display, overlay;
  transition-duration: 120ms;
  transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
  transition-behavior: allow-discrete;
}

@media (prefers-reduced-motion: no-preference) {
  .card {
    transform: translate3d(0, var(--enter-y, 6px), 0) scale(0.975);
  }
}

.card[data-open="true"]:not([data-closing="true"]) {
  display: block;
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
  transition-duration: 150ms;
}

@media (prefers-reduced-motion: no-preference) {
  @starting-style {
    .card[data-open="true"]:not([data-closing="true"]) {
      transform: translate3d(0, var(--enter-y, 6px), 0) scale(0.975);
    }
  }
}

.card[data-open="true"][data-closing="true"] {
  display: block;
  opacity: 0;
  transition-duration: 120ms;
}

@media (prefers-reduced-motion: no-preference) {
  .card[data-open="true"][data-closing="true"] {
    transform: translate3d(0, var(--enter-y, 6px), 0) scale(0.975);
  }
}

.card[data-theme="dark"] {
  --bg: #182026;
  --fg: #f1f5f9;
  --muted: #94a3b8;
  --divider: rgba(148, 163, 184, 0.2);
  --btn-bg: rgba(148, 163, 184, 0.14);
  --btn-bg-hover: rgba(148, 163, 184, 0.24);
  --accent: #2dd4bf;
  --accent-text: #5eead4;
  --accent-soft: rgba(15, 118, 110, 0.28);
  --accent-solid: #0f766e;
  --danger-fg: #fca5a5;
  --focus-ring: #2dd4bf;
  --shadow: 0 0 0 1px rgba(255, 255, 255, 0.1), 0 14px 36px rgba(0, 0, 0, 0.52), 0 3px 10px rgba(0, 0, 0, 0.34);
}

.card[data-theme="light"] {
  --bg: #ffffff;
  --fg: #0f172a;
  --muted: #475569;
  --divider: rgba(15, 23, 42, 0.12);
  --btn-bg: rgba(15, 23, 42, 0.06);
  --btn-bg-hover: rgba(15, 23, 42, 0.12);
  --accent: #0f766e;
  --accent-text: #0f766e;
  --accent-soft: rgba(15, 118, 110, 0.12);
  --accent-solid: #0f766e;
  --danger-fg: #b91c1c;
  --focus-ring: #0f766e;
  --shadow: 0 0 0 1px rgba(15, 23, 42, 0.1), 0 14px 34px rgba(15, 23, 42, 0.16), 0 2px 8px rgba(15, 23, 42, 0.08);
}

@media (forced-colors: active) {
  .card {
    border-color: CanvasText;
  }
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 8px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--divider);
  direction: ltr;
}

.meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--muted);
}

.lang-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--accent);
  flex-shrink: 0;
}

.actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid transparent;
  background: var(--btn-bg);
  color: var(--fg);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
  min-height: 26px;
  padding: 4px 9px;
  border-radius: 7px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, color 140ms ease-out, scale 150ms ease-out;
}

.btn.has-icon {
  padding-inline-start: 7px;
  padding-inline-end: 9px;
}

.btn:not(:disabled):active {
  scale: 0.96;
}

@media (hover: hover) {
  .btn:hover {
    background: var(--btn-bg-hover);
  }
}

.btn:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.btn[hidden] {
  display: none !important;
}

.icon-swap {
  display: inline-grid;
  place-items: center;
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

.icon-layer {
  grid-area: 1 / 1;
  display: inline-flex;
  transition-property: opacity, filter, scale;
  transition-duration: 300ms;
  transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
}

.icon-copy {
  opacity: 1;
  scale: 1;
  filter: blur(0px);
}

.icon-check {
  opacity: 0;
  scale: 0.25;
  filter: blur(4px);
  color: var(--accent-text);
}

.btn[data-copied="true"] .icon-copy {
  opacity: 0;
  scale: 0.25;
  filter: blur(4px);
}

.btn[data-copied="true"] .icon-check {
  opacity: 1;
  scale: 1;
  filter: blur(0px);
}

@media (prefers-reduced-motion: reduce) {
  .icon-layer {
    scale: 1 !important;
    filter: blur(0px) !important;
    transition-property: opacity;
    transition-duration: 150ms;
  }
}

.body {
  font-size: 14.5px;
  line-height: 1.55;
  max-height: min(46vh, 320px);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  word-break: break-word;
  overflow-wrap: break-word;
  unicode-bidi: isolate;
  text-align: start;
}

.body[dir="rtl"] {
  line-height: 1.65;
}

.body a {
  color: var(--accent-text);
  text-decoration: underline;
  text-underline-position: from-font;
  text-underline-offset: 2px;
}

.body img.tgtr-orig-emoji {
  width: 1.15em;
  height: 1.15em;
  vertical-align: -0.2em;
  object-fit: contain;
  display: inline-block;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.ai-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--divider);
  direction: ltr;
}

.ai-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 25px;
  padding: 3px 9px;
  border-radius: 7px;
  border: 1px solid var(--divider);
  background: var(--btn-bg);
  color: var(--fg);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, border-color 140ms ease-out, scale 150ms ease-out;
}

.ai-btn.primary {
  background: var(--accent-soft);
  color: var(--accent-text);
}

.ai-btn:disabled {
  opacity: 0.55;
  cursor: wait;
}

.ai-btn:not(:disabled):active {
  scale: 0.96;
}

@media (hover: hover) {
  .ai-btn.primary:not(:disabled):hover {
    background: var(--accent-solid);
    color: #ffffff;
    border-color: transparent;
  }
  .ai-btn:not(.primary):not(:disabled):hover {
    background: var(--btn-bg-hover);
  }
}

.ai-btn:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.ai-panel {
  margin-top: 8px;
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid var(--divider);
  background: var(--btn-bg);
  display: flex;
  flex-direction: column;
  gap: 7px;
  direction: ltr;
}

.ai-loading {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--muted);
}

.ai-spin {
  width: 11px;
  height: 11px;
  border-radius: 999px;
  border: 1.5px solid var(--divider);
  border-top-color: var(--accent);
  animation: tgtr-ai-spin 850ms linear infinite;
}

@keyframes tgtr-ai-spin {
  to {
    transform: rotate(360deg);
  }
}

.ai-result-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--fg);
  overflow-wrap: anywhere;
}

.ai-bullets {
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--fg);
  overflow-wrap: anywhere;
}

.ai-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--muted);
}

.ai-note[data-error="true"] {
  color: var(--danger-fg);
}

.ai-panel-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
`;

function createCopyIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.85');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const rect = document.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', '9');
  rect.setAttribute('y', '9');
  rect.setAttribute('width', '12');
  rect.setAttribute('height', '12');
  rect.setAttribute('rx', '2');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1');

  svg.append(rect, path);
  return svg;
}

function createCheckIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.1');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const poly = document.createElementNS(SVG_NS, 'polyline');
  poly.setAttribute('points', '20 6 9 17 4 12');

  svg.appendChild(poly);
  return svg;
}

export interface HoverPopoverOptions {
  getHoverDelayMs: () => number;
  isDarkTheme: () => boolean;
  onTogglePeekOriginal: (record: TranslatedRecord) => void;
  onAiAssist?: (record: TranslatedRecord, mode: 'retranslate' | 'explain') => Promise<AiAssistResponseMessage>;
  onApplyAiTranslation?: (record: TranslatedRecord, translatedText: string) => void;
  onOpenAiSettings?: () => void;
}

export class OriginalHoverPopover {
  private host: HTMLDivElement | null = null;
  private card: HTMLDivElement | null = null;
  private metaLabel: HTMLSpanElement | null = null;
  private bodyEl: HTMLDivElement | null = null;
  private copyBtn: HTMLButtonElement | null = null;
  private copyTextEl: HTMLSpanElement | null = null;
  private peekBtn: HTMLButtonElement | null = null;
  private statusLive: HTMLSpanElement | null = null;
  private aiBarEl: HTMLDivElement | null = null;
  private aiRetranslateBtn: HTMLButtonElement | null = null;
  private aiExplainBtn: HTMLButtonElement | null = null;
  private aiPanelEl: HTMLDivElement | null = null;

  private activeRecord: TranslatedRecord | null = null;
  private activeTrigger: HTMLElement | null = null;
  private aiRequestToken = 0;
  private showTimer: number | null = null;
  private hideTimer: number | null = null;
  private copyResetTimer: number | null = null;
  private pointerInsideCard = false;
  private focusInsideCard = false;
  private pinned = false;
  private openedByKeyboard = false;

  private readonly boundKeydown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape' && this.isOpen()) {
      const restoreTarget = this.activeTrigger;
      const shouldRestoreFocus =
        this.openedByKeyboard || (this.host !== null && document.activeElement === this.host);
      this.hideImmediate();
      if (shouldRestoreFocus && restoreTarget?.isConnected) {
        restoreTarget.focus({ preventScroll: true });
      }
    }
  };

  private readonly boundOutsidePointerDown = (ev: PointerEvent): void => {
    if (!this.pinned || !this.isOpen()) return;
    const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
    if (this.host && path.includes(this.host)) return;
    if (this.activeTrigger && path.includes(this.activeTrigger)) return;
    this.pinned = false;
    this.card?.removeAttribute('data-pinned');
    void this.hideAnimated();
  };

  private readonly boundScroll = (): void => {
    if (this.isOpen() && this.activeTrigger) {
      if (!this.activeTrigger.isConnected) {
        this.hideImmediate();
        return;
      }
      this.positionCard(this.activeTrigger);
    }
  };

  constructor(private readonly opts: HoverPopoverOptions) {}

  private ensureMounted(): void {
    if (this.host?.isConnected && this.card) return;

    document.getElementById(PORTAL_ID)?.remove();

    const host = document.createElement('div');
    host.id = PORTAL_ID;
    host.setAttribute('data-tgtr-owned', 'true');
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = POPOVER_CSS;
    shadow.appendChild(style);

    const card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', t('popover_aria'));
    card.setAttribute('data-open', 'false');
    card.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');
    if (typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype) {
      card.setAttribute('popover', 'manual');
    }

    const header = document.createElement('div');
    header.className = 'header';

    const meta = document.createElement('span');
    meta.className = 'meta';
    const dot = document.createElement('span');
    dot.className = 'lang-dot';
    dot.setAttribute('aria-hidden', 'true');
    const metaLabel = document.createElement('span');
    metaLabel.textContent = t('popover_aria');
    meta.append(dot, metaLabel);

    const actions = document.createElement('div');
    actions.className = 'actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn has-icon';
    copyBtn.setAttribute('data-copied', 'false');

    const iconSwap = document.createElement('span');
    iconSwap.className = 'icon-swap';
    iconSwap.setAttribute('aria-hidden', 'true');
    const copyLayer = document.createElement('span');
    copyLayer.className = 'icon-layer icon-copy';
    copyLayer.appendChild(createCopyIcon());
    const checkLayer = document.createElement('span');
    checkLayer.className = 'icon-layer icon-check';
    checkLayer.appendChild(createCheckIcon());
    iconSwap.append(copyLayer, checkLayer);

    const copyTextEl = document.createElement('span');
    copyTextEl.textContent = t('popover_copy');
    copyBtn.append(iconSwap, copyTextEl);
    copyBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      void this.handleCopy();
    });

    const peekBtn = document.createElement('button');
    peekBtn.type = 'button';
    peekBtn.className = 'btn';
    peekBtn.textContent = t('popover_peek');
    peekBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const rec = this.activeRecord;
      this.hideImmediate();
      if (rec) this.opts.onTogglePeekOriginal(rec);
    });

    actions.append(copyBtn, peekBtn);
    header.append(meta, actions);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'body';

    const statusLive = document.createElement('span');
    statusLive.className = 'sr-only';
    statusLive.setAttribute('role', 'status');
    statusLive.setAttribute('aria-live', 'polite');

    const aiBarEl = document.createElement('div');
    aiBarEl.className = 'ai-bar';
    aiBarEl.hidden = !this.opts.onAiAssist;

    const aiRetranslateBtn = document.createElement('button');
    aiRetranslateBtn.type = 'button';
    aiRetranslateBtn.className = 'ai-btn primary';
    aiRetranslateBtn.setAttribute('data-ai-mode', 'retranslate');
    aiRetranslateBtn.textContent = t('popover_ai_retranslate');
    aiRetranslateBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      void this.triggerAiAssist('retranslate');
    });

    const aiExplainBtn = document.createElement('button');
    aiExplainBtn.type = 'button';
    aiExplainBtn.className = 'ai-btn';
    aiExplainBtn.setAttribute('data-ai-mode', 'explain');
    aiExplainBtn.textContent = t('popover_ai_explain');
    aiExplainBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      void this.triggerAiAssist('explain');
    });

    aiBarEl.append(aiRetranslateBtn, aiExplainBtn);

    const aiPanelEl = document.createElement('div');
    aiPanelEl.className = 'ai-panel';
    aiPanelEl.hidden = true;

    card.append(header, bodyEl, aiBarEl, aiPanelEl, statusLive);

    card.addEventListener('pointerenter', () => {
      this.pointerInsideCard = true;
      this.clearHideTimer();
    });
    card.addEventListener('pointerleave', () => {
      this.pointerInsideCard = false;
      if (!this.pinned && !this.focusInsideCard) {
        this.scheduleHide();
      }
    });
    card.addEventListener('focusin', () => {
      this.focusInsideCard = true;
      this.clearHideTimer();
    });
    card.addEventListener('focusout', (ev) => {
      const next = ev.relatedTarget as Node | null;
      if (next && card.contains(next)) return;
      this.focusInsideCard = false;
      if (!this.pinned && !this.pointerInsideCard) {
        this.scheduleHide();
      }
    });

    shadow.appendChild(card);
    document.documentElement.appendChild(host);

    document.addEventListener('keydown', this.boundKeydown, true);
    document.addEventListener('pointerdown', this.boundOutsidePointerDown, true);
    window.addEventListener('scroll', this.boundScroll, true);

    this.host = host;
    this.card = card;
    this.metaLabel = metaLabel;
    this.bodyEl = bodyEl;
    this.copyBtn = copyBtn;
    this.copyTextEl = copyTextEl;
    this.peekBtn = peekBtn;
    this.statusLive = statusLive;
    this.aiBarEl = aiBarEl;
    this.aiRetranslateBtn = aiRetranslateBtn;
    this.aiExplainBtn = aiExplainBtn;
    this.aiPanelEl = aiPanelEl;
  }

  attachTrigger(
    containerEl: HTMLElement,
    badgeEl: HTMLElement | null,
    record: TranslatedRecord,
    signal?: AbortSignal,
  ): void {
    const listenerOpts = signal ? { signal } : undefined;
    containerEl.addEventListener(
      'pointerenter',
      () => {
        if (this.pinned) return;
        this.openedByKeyboard = false;
        this.scheduleShow(containerEl, record);
      },
      listenerOpts,
    );
    containerEl.addEventListener(
      'pointerleave',
      () => {
        if (this.pinned) return;
        this.clearShowTimer();
        this.scheduleHide();
      },
      listenerOpts,
    );
    if (badgeEl) {
      badgeEl.addEventListener(
        'click',
        (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          this.openedByKeyboard = ev.detail === 0;
          this.togglePin(badgeEl, record);
        },
        listenerOpts,
      );
      badgeEl.addEventListener(
        'focus',
        () => {
          if (this.pinned) return;
          this.openedByKeyboard = true;
          this.scheduleShow(badgeEl, record);
        },
        listenerOpts,
      );
      badgeEl.addEventListener(
        'blur',
        (ev) => {
          if (this.pinned) return;
          const next = ev.relatedTarget as Node | null;
          if (next && (next === this.host || this.card?.contains(next))) return;
          this.clearShowTimer();
          this.scheduleHide();
        },
        listenerOpts,
      );
    }
  }

  isOpen(): boolean {
    return (
      this.card?.getAttribute('data-open') === 'true' &&
      this.card?.getAttribute('data-closing') !== 'true'
    );
  }

  private togglePin(triggerEl: HTMLElement, record: TranslatedRecord): void {
    this.clearShowTimer();
    this.clearHideTimer();
    if (this.isOpen() && this.pinned) {
      this.pinned = false;
      this.card?.removeAttribute('data-pinned');
      void this.hideAnimated();
      return;
    }

    this.pinned = true;
    this.show(triggerEl, record);
    this.card?.setAttribute('data-pinned', 'true');
  }

  private clearShowTimer(): void {
    if (this.showTimer !== null) {
      window.clearTimeout(this.showTimer);
      this.showTimer = null;
    }
  }

  private clearHideTimer(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  private scheduleShow(triggerEl: HTMLElement, record: TranslatedRecord): void {
    this.clearHideTimer();
    this.clearShowTimer();
    const delay = this.isOpen() ? FAST_SWITCH_MS : Math.max(0, this.opts.getHoverDelayMs());
    this.showTimer = window.setTimeout(() => {
      this.showTimer = null;
      this.show(triggerEl, record);
    }, delay);
  }

  private scheduleHide(): void {
    this.clearHideTimer();
    this.hideTimer = window.setTimeout(() => {
      this.hideTimer = null;
      if (!this.pointerInsideCard && !this.focusInsideCard && !this.pinned) {
        void this.hideAnimated();
      }
    }, HIDE_GRACE_MS);
  }

  show(triggerEl: HTMLElement, record: TranslatedRecord): void {
    if (!triggerEl.isConnected) return;
    this.ensureMounted();
    if (!this.card || !this.bodyEl || !this.metaLabel || !this.copyBtn || !this.copyTextEl) return;

    this.card.removeAttribute('data-closing');
    if (this.copyResetTimer !== null) {
      window.clearTimeout(this.copyResetTimer);
      this.copyResetTimer = null;
    }

    this.activeRecord = record;
    this.activeTrigger = triggerEl;
    this.card.setAttribute('data-theme', this.opts.isDarkTheme() ? 'dark' : 'light');
    this.card.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');
    this.card.setAttribute('aria-label', t('popover_aria'));

    const srcCode = record.detectedSourceLang ? record.detectedSourceLang.toUpperCase() : t('popover_src_raw');
    const kind = record.message.surfaceKind ?? (record.message.isReplyQuote ? 'reply-quote' : 'message');
    this.metaLabel.textContent =
      kind === 'reply-quote'
        ? t('popover_meta_quote', { src: srcCode })
        : kind === 'pinned'
          ? t('popover_meta_pinned', { src: srcCode })
          : t('popover_meta_text', { src: srcCode });
    if (this.peekBtn) {
      this.peekBtn.textContent = t('popover_peek');
      this.peekBtn.hidden = kind !== 'message';
    }
    if (this.aiRetranslateBtn) this.aiRetranslateBtn.textContent = t('popover_ai_retranslate');
    if (this.aiExplainBtn) this.aiExplainBtn.textContent = t('popover_ai_explain');
    this.copyBtn.setAttribute('data-copied', 'false');
    this.copyTextEl.textContent = t('popover_copy');

    const frag = record.originalFragment.cloneNode(true);
    this.bodyEl.replaceChildren(frag);
    this.bodyEl.setAttribute('dir', record.message.originalDir);

    if (this.aiBarEl && this.aiPanelEl) {
      const canAi = Boolean(this.opts.onAiAssist);
      this.aiBarEl.hidden = !canAi;
      if (this.activeRecord !== record || !this.aiPanelEl.hasAttribute('data-has-content')) {
        this.aiPanelEl.hidden = true;
        this.aiPanelEl.replaceChildren();
        this.aiPanelEl.removeAttribute('data-has-content');
      }
      if (this.aiRetranslateBtn) this.aiRetranslateBtn.disabled = false;
      if (this.aiExplainBtn) this.aiExplainBtn.disabled = false;
    }

    this.card.setAttribute('data-open', 'true');
    if (typeof (this.card as HTMLElement & { showPopover?: () => void }).showPopover === 'function') {
      try {
        (this.card as HTMLElement & { showPopover: () => void }).showPopover();
      } catch {
        // Already open or unsupported in test DOM.
      }
    }

    this.positionCard(triggerEl);
  }

  private async triggerAiAssist(mode: 'retranslate' | 'explain'): Promise<void> {
    if (!this.opts.onAiAssist || !this.activeRecord || !this.aiPanelEl || !this.card) return;

    const record = this.activeRecord;
    this.pinned = true;
    this.card.setAttribute('data-pinned', 'true');
    const token = ++this.aiRequestToken;

    if (this.aiRetranslateBtn) this.aiRetranslateBtn.disabled = true;
    if (this.aiExplainBtn) this.aiExplainBtn.disabled = true;

    this.aiPanelEl.hidden = false;
    this.aiPanelEl.setAttribute('data-has-content', 'true');
    const loadingRow = document.createElement('div');
    loadingRow.className = 'ai-loading';
    const spin = document.createElement('span');
    spin.className = 'ai-spin';
    spin.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = mode === 'retranslate' ? t('popover_ai_loading_retranslate') : t('popover_ai_loading_explain');
    loadingRow.append(spin, label);
    this.aiPanelEl.replaceChildren(loadingRow);
    if (this.activeTrigger) this.positionCard(this.activeTrigger);

    try {
      const res = await this.opts.onAiAssist(record, mode);
      if (token !== this.aiRequestToken || !this.aiPanelEl || this.activeRecord !== record) return;
      this.renderAiResult(record, mode, res);
    } catch {
      if (token !== this.aiRequestToken || !this.aiPanelEl || this.activeRecord !== record) return;
      this.renderAiResult(record, mode, {
        ok: false,
        code: 'NETWORK',
        error: t('popover_ai_network_err'),
        retryable: true,
      });
    } finally {
      if (token === this.aiRequestToken) {
        if (this.aiRetranslateBtn) this.aiRetranslateBtn.disabled = false;
        if (this.aiExplainBtn) this.aiExplainBtn.disabled = false;
        if (this.activeTrigger && this.isOpen()) this.positionCard(this.activeTrigger);
      }
    }
  }

  private renderAiResult(
    record: TranslatedRecord,
    mode: 'retranslate' | 'explain',
    res: AiAssistResponseMessage,
  ): void {
    if (!this.aiPanelEl) return;
    this.aiPanelEl.replaceChildren();

    if (!res.ok) {
      const note = document.createElement('p');
      note.className = 'ai-note';
      if (res.code === 'MISSING_KEY') {
        note.textContent = t('popover_ai_missing_key');
        const row = document.createElement('div');
        row.className = 'ai-panel-actions';
        const setupBtn = document.createElement('button');
        setupBtn.type = 'button';
        setupBtn.className = 'ai-btn primary';
        setupBtn.textContent = t('btn_setup_ai');
        setupBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.opts.onOpenAiSettings?.();
        });
        row.appendChild(setupBtn);
        this.aiPanelEl.append(note, row);
      } else {
        note.setAttribute('data-error', 'true');
        note.textContent = res.error;
        const row = document.createElement('div');
        row.className = 'ai-panel-actions';
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'ai-btn primary';
        retryBtn.textContent = t('btn_retry');
        retryBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          void this.triggerAiAssist(mode);
        });
        row.appendChild(retryBtn);
        this.aiPanelEl.append(note, row);
      }
      return;
    }

    const aiOutDir = isRtlLanguage(record.targetLang) ? 'rtl' : 'ltr';
    if (res.text) {
      const p = document.createElement('p');
      p.className = 'ai-result-text';
      p.setAttribute('dir', aiOutDir);
      p.textContent = res.text;
      this.aiPanelEl.appendChild(p);
    }

    if (res.bullets && res.bullets.length > 0) {
      const ul = document.createElement('ul');
      ul.className = 'ai-bullets';
      ul.setAttribute('dir', aiOutDir);
      for (const b of res.bullets) {
        const li = document.createElement('li');
        li.textContent = b;
        ul.appendChild(li);
      }
      this.aiPanelEl.appendChild(ul);
    }

    const row = document.createElement('div');
    row.className = 'ai-panel-actions';
    if (mode === 'retranslate' && res.text && this.opts.onApplyAiTranslation) {
      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'ai-btn primary';
      applyBtn.textContent = t('popover_ai_apply');
      applyBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.opts.onApplyAiTranslation?.(record, res.text);
        applyBtn.textContent = t('popover_ai_applied');
        applyBtn.disabled = true;
      });
      row.appendChild(applyBtn);
    }

    const copyContent = [res.text, ...(res.bullets ?? []).map((b) => `- ${b}`)].filter(Boolean).join('\n');
    if (copyContent) {
      const copyAiBtn = document.createElement('button');
      copyAiBtn.type = 'button';
      copyAiBtn.className = 'ai-btn';
      copyAiBtn.textContent = t('popover_ai_copy');
      copyAiBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        try {
          await navigator.clipboard.writeText(copyContent);
          copyAiBtn.textContent = t('popover_copied');
          window.setTimeout(() => {
            copyAiBtn.textContent = t('popover_ai_copy');
          }, 1300);
        } catch {
          copyAiBtn.textContent = t('popover_copy_failed');
        }
      });
      row.appendChild(copyAiBtn);
    }

    if (row.childElementCount > 0) {
      this.aiPanelEl.appendChild(row);
    }
  }

  private positionCard(triggerEl: HTMLElement): void {
    if (!this.card) return;
    const margin = 12;
    const gap = 8;
    const triggerRect = triggerEl.getBoundingClientRect();
    const cardRect = this.card.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;

    const cardWidth = cardRect.width || 320;
    const cardHeight = cardRect.height || 120;

    // Prefer above the bubble when space allows, otherwise place below.
    let placement: 'top' | 'bottom' = 'top';
    let top = triggerRect.top - cardHeight - gap;
    if (top < margin) {
      top = triggerRect.bottom + gap;
      placement = 'bottom';
    }
    if (top + cardHeight > vh - margin) {
      top = Math.max(margin, vh - cardHeight - margin);
    }

    let left = triggerRect.left;
    if (left + cardWidth > vw - margin) {
      left = vw - cardWidth - margin;
    }
    left = Math.max(margin, left);

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    const anchorX = Math.min(Math.max(triggerCenterX - left, 16), Math.max(16, cardWidth - 16));
    this.card.setAttribute('data-placement', placement);
    this.card.style.setProperty('--enter-y', placement === 'top' ? '6px' : '-6px');
    this.card.style.transformOrigin = `${Math.round(anchorX)}px ${placement === 'top' ? '100%' : '0%'}`;
    this.card.style.top = `${Math.round(top)}px`;
    this.card.style.left = `${Math.round(left)}px`;
  }

  private async handleCopy(): Promise<void> {
    const text = this.activeRecord?.originalPlainText || this.activeRecord?.message.plainText;
    if (!text || !this.copyBtn || !this.copyTextEl) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copyBtn.setAttribute('data-copied', 'true');
      this.copyTextEl.textContent = t('popover_copied');
      if (this.statusLive) this.statusLive.textContent = t('popover_copy_live');
      if (this.copyResetTimer !== null) window.clearTimeout(this.copyResetTimer);
      this.copyResetTimer = window.setTimeout(() => {
        if (this.copyBtn) this.copyBtn.setAttribute('data-copied', 'false');
        if (this.copyTextEl) this.copyTextEl.textContent = t('popover_copy');
      }, 1500);
    } catch {
      this.copyBtn.setAttribute('data-copied', 'false');
      this.copyTextEl.textContent = t('popover_copy_failed');
    }
  }

  private finishClose(): void {
    if (!this.card) return;
    this.card.setAttribute('data-open', 'false');
    this.card.removeAttribute('data-closing');
    this.card.removeAttribute('data-pinned');
    if (typeof (this.card as HTMLElement & { hidePopover?: () => void }).hidePopover === 'function') {
      try {
        (this.card as HTMLElement & { hidePopover: () => void }).hidePopover();
      } catch {
        // Not open or unsupported.
      }
    }
  }

  private async hideAnimated(): Promise<void> {
    this.clearShowTimer();
    this.clearHideTimer();
    this.pointerInsideCard = false;
    this.focusInsideCard = false;
    this.pinned = false;

    if (!this.card || this.card.getAttribute('data-open') !== 'true') return;

    this.card.setAttribute('data-closing', 'true');
    const animations =
      typeof this.card.getAnimations === 'function' ? this.card.getAnimations({ subtree: true }) : [];

    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise<void>((resolve) => window.setTimeout(resolve, EXIT_MAX_MS)),
      ]);
    }

    if (!this.card || this.card.getAttribute('data-closing') !== 'true') return;
    this.activeRecord = null;
    this.activeTrigger = null;
    this.aiRequestToken++;
    if (this.aiPanelEl) {
      this.aiPanelEl.hidden = true;
      this.aiPanelEl.replaceChildren();
      this.aiPanelEl.removeAttribute('data-has-content');
    }
    this.finishClose();
  }

  hideImmediate(): void {
    this.clearShowTimer();
    this.clearHideTimer();
    if (this.copyResetTimer !== null) {
      window.clearTimeout(this.copyResetTimer);
      this.copyResetTimer = null;
    }
    this.pointerInsideCard = false;
    this.focusInsideCard = false;
    this.pinned = false;
    this.openedByKeyboard = false;
    this.activeRecord = null;
    this.activeTrigger = null;
    this.aiRequestToken++;
    if (this.aiPanelEl) {
      this.aiPanelEl.hidden = true;
      this.aiPanelEl.replaceChildren();
      this.aiPanelEl.removeAttribute('data-has-content');
    }
    this.finishClose();
  }

  destroy(): void {
    this.hideImmediate();
    document.removeEventListener('keydown', this.boundKeydown, true);
    document.removeEventListener('pointerdown', this.boundOutsidePointerDown, true);
    window.removeEventListener('scroll', this.boundScroll, true);
    this.host?.remove();
    this.host = null;
    this.card = null;
  }
}
