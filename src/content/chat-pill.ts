import { getActiveUiLocale, isRtlUiLocale, t } from '../shared/i18n';
import { getTargetLangOptionLabel, getTargetLangShort, normalizeQuickLangs } from '../shared/languages';
import { syncSegmentedThumb } from '../shared/motion';
import type { ActiveTargetLang, TargetLang } from '../shared/types';

const PILL_ID = 'tgtr-chat-pill';

const PILL_CSS = `
:host {
  all: initial;
  font-family: "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

[hidden] {
  display: none !important;
}

.dock {
  position: fixed;
  top: 64px;
  right: 18px;
  z-index: 2147483640;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  pointer-events: none;
  direction: ltr;
}

.dock[data-theme="dark"] {
  --bg: rgba(24, 32, 38, 0.94);
  --fg: #f1f5f9;
  --muted: #94a3b8;
  --seg-hover: rgba(148, 163, 184, 0.16);
  --active-bg: #0f766e;
  --active-fg: #ffffff;
  --dot-idle: #64748b;
  --dot-active: #2dd4bf;
  --dot-ring: rgba(148, 163, 184, 0.28);
  --focus-ring: #2dd4bf;
  --offer-border: rgba(45, 212, 191, 0.28);
  --offer-cta-bg: rgba(15, 118, 110, 0.28);
  --offer-cta-fg: #99f6e4;
  --shadow: 0 0 0 1px rgba(255, 255, 255, 0.1), 0 10px 28px rgba(0, 0, 0, 0.42), 0 2px 6px rgba(0, 0, 0, 0.28);
}

.dock[data-theme="light"] {
  --bg: rgba(255, 255, 255, 0.96);
  --fg: #0f172a;
  --muted: #475569;
  --seg-hover: rgba(15, 23, 42, 0.06);
  --active-bg: #0f766e;
  --active-fg: #ffffff;
  --dot-idle: #94a3b8;
  --dot-active: #0f766e;
  --dot-ring: rgba(15, 23, 42, 0.18);
  --focus-ring: #0f766e;
  --offer-border: rgba(15, 118, 110, 0.26);
  --offer-cta-bg: rgba(15, 118, 110, 0.12);
  --offer-cta-fg: #0f766e;
  --shadow: 0 0 0 1px rgba(15, 23, 42, 0.09), 0 10px 26px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.07);
}

.wrap {
  pointer-events: auto;
  display: none;
  align-items: center;
  gap: 6px;
  padding: 4px;
  border-radius: 12px;
  border: 1px solid transparent;
  background: var(--bg);
  color: var(--fg);
  box-shadow: var(--shadow);
  backdrop-filter: blur(12px) saturate(140%);
  user-select: none;
  direction: ltr;
  opacity: 0;
  transition-property: opacity, transform, display;
  transition-duration: 130ms;
  transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
  transition-behavior: allow-discrete;
}

@media (prefers-reduced-motion: no-preference) {
  .wrap {
    transform: translate3d(0, -6px, 0) scale(0.97);
  }
}

.wrap[data-hidden="false"] {
  display: inline-flex;
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
  transition-duration: 180ms;
}

@media (prefers-reduced-motion: no-preference) {
  @starting-style {
    .wrap[data-hidden="false"] {
      transform: translate3d(0, -6px, 0) scale(0.97);
    }
  }
}

.offer-card {
  pointer-events: auto;
  display: none;
  align-items: center;
  gap: 6px;
  padding: 5px 6px 5px 10px;
  border-radius: 10px;
  border: 1px solid var(--offer-border);
  background: var(--bg);
  color: var(--fg);
  box-shadow: var(--shadow);
  backdrop-filter: blur(12px) saturate(140%);
  user-select: none;
  opacity: 0;
  transition-property: opacity, transform, display;
  transition-duration: 130ms;
  transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
  transition-behavior: allow-discrete;
}

@media (prefers-reduced-motion: no-preference) {
  .offer-card {
    transform: translate3d(0, -4px, 0) scale(0.97);
  }
}

.offer-card[data-open="true"] {
  display: inline-flex;
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
  transition-duration: 180ms;
}

@media (prefers-reduced-motion: no-preference) {
  @starting-style {
    .offer-card[data-open="true"] {
      transform: translate3d(0, -4px, 0) scale(0.97);
    }
  }
}

.offer-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  white-space: nowrap;
}

.offer-btn,
.offer-close {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  border-radius: 6px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, border-color 140ms ease-out, scale 150ms ease-out;
}

.offer-btn {
  min-height: 22px;
  min-width: 28px;
  padding: 2px 8px;
  background: var(--offer-cta-bg);
  color: var(--offer-cta-fg);
  border-color: var(--offer-border);
}

.offer-close {
  width: 22px;
  height: 22px;
  padding: 0;
  background: transparent;
  color: var(--muted);
}

@media (hover: hover) {
  .offer-btn:hover {
    background: var(--active-bg);
    color: var(--active-fg);
    border-color: transparent;
  }
  .offer-close:hover {
    background: var(--seg-hover);
    color: var(--fg);
  }
}

.offer-btn:active,
.offer-close:active {
  scale: 0.96;
}

.offer-btn:focus-visible,
.offer-close:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 1px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 4px 0 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
}

.dot-slot {
  width: 10px;
  height: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dot {
  box-sizing: border-box;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--dot-idle);
  transition: background-color 140ms ease-out;
}

.wrap[data-active="true"] .dot {
  background: var(--dot-active);
}

.wrap[data-translating="true"] .dot {
  width: 10px;
  height: 10px;
  background: transparent;
  border: 1.5px solid var(--dot-ring);
  border-top-color: var(--dot-active);
  animation: tgtr-spin 850ms linear infinite;
}

@keyframes tgtr-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .wrap[data-translating="true"] .dot {
    animation-duration: 6s;
  }
}

@media (forced-colors: active) {
  .wrap {
    backdrop-filter: none;
    border-color: CanvasText;
  }
  .wrap[data-translating="true"] .dot {
    forced-color-adjust: none;
    border-color: GrayText;
    border-top-color: Highlight;
  }
}

.seg {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.seg-thumb {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 0;
  border-radius: 7px;
  border: 1px solid transparent;
  background: var(--active-bg);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14);
  opacity: 0;
  pointer-events: none;
}

@media (prefers-reduced-motion: no-preference) {
  .seg-thumb[data-ready="true"] {
    transition:
      transform 220ms cubic-bezier(0.2, 0, 0, 1),
      width 220ms cubic-bezier(0.2, 0, 0, 1),
      opacity 140ms ease-out;
  }
}

.btn {
  position: relative;
  z-index: 1;
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--fg);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
  min-height: 26px;
  min-width: 34px;
  padding: 5px 10px;
  border-radius: 7px;
  text-box: trim-both cap alphabetic;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, color 140ms ease-out, scale 150ms ease-out;
}

.btn:not(:disabled):active {
  scale: 0.96;
}

@media (hover: hover) {
  .btn:not([aria-pressed="true"]):hover {
    background: var(--seg-hover);
  }
}

.btn[aria-pressed="true"] {
  background: var(--active-bg);
  color: var(--active-fg);
}

.seg[data-thumb-ready="true"] .btn[aria-pressed="true"] {
  background: transparent;
}

.btn:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 1px;
}

.catchup-sep {
  width: 1px;
  height: 16px;
  background: var(--dot-ring);
  margin-inline: 1px;
}

.catchup-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: var(--offer-cta-bg);
  color: var(--offer-cta-fg);
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, color 140ms ease-out, scale 150ms ease-out;
}

@media (hover: hover) {
  .catchup-btn:hover {
    background: var(--active-bg);
    color: var(--active-fg);
  }
}

.catchup-btn:active {
  scale: 0.96;
}

.catchup-btn:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 1px;
}

@media (forced-colors: active) {
  .seg-thumb {
    display: none;
  }
  .seg[data-thumb-ready="true"] .btn[aria-pressed="true"],
  .btn[aria-pressed="true"] {
    background: Highlight;
    color: HighlightText;
  }
}
`;

export interface ChatPillState {
  visible: boolean;
  dark: boolean;
  targetLang: TargetLang;
  quickLangs?: [ActiveTargetLang, ActiveTargetLang];
  chatTitle: string;
  brandLabel?: string;
  showCatchup?: boolean;
  translating?: boolean;
  autoOffer?: { label: string } | null;
  rightOffsetPx?: number;
}

export class FloatingChatPill {
  private host: HTMLDivElement | null = null;
  private dock: HTMLDivElement | null = null;
  private wrap: HTMLDivElement | null = null;
  private brandTextEl: HTMLSpanElement | null = null;
  private segEl: HTMLDivElement | null = null;
  private catchupSepEl: HTMLSpanElement | null = null;
  private catchupBtn: HTMLButtonElement | null = null;
  private offerCard: HTMLDivElement | null = null;
  private offerLabelEl: HTMLSpanElement | null = null;
  private offerSlotBtns: HTMLButtonElement[] = [];
  private offerCloseBtn: HTMLButtonElement | null = null;
  private thumb: HTMLSpanElement | null = null;
  private buttons = new Map<TargetLang, HTMLButtonElement>();
  private resizeObserver: ResizeObserver | null = null;
  private currentLang: TargetLang = 'off';
  private renderedSegSig = '';
  private renderedOfferSig = '';
  private wasVisible = false;

  constructor(
    private readonly onSelectLang: (lang: TargetLang) => void,
    private readonly onDismissOffer?: () => void,
    private readonly onCatchup?: () => void,
  ) {}

  private ensureMounted(): void {
    if (this.host?.isConnected && this.wrap && this.dock) return;

    document.getElementById(PILL_ID)?.remove();

    const host = document.createElement('div');
    host.id = PILL_ID;
    host.setAttribute('data-tgtr-owned', 'true');
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = PILL_CSS;
    shadow.appendChild(style);

    const dock = document.createElement('div');
    dock.className = 'dock';
    dock.setAttribute('data-theme', 'dark');
    dock.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');

    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', t('pill_aria'));
    wrap.setAttribute('data-hidden', 'true');
    wrap.setAttribute('data-translating', 'false');

    const brand = document.createElement('span');
    brand.className = 'brand';
    const dotSlot = document.createElement('span');
    dotSlot.className = 'dot-slot';
    dotSlot.setAttribute('aria-hidden', 'true');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dotSlot.appendChild(dot);
    const brandText = document.createElement('span');
    brandText.textContent = 'CG';
    brand.append(dotSlot, brandText);

    const seg = document.createElement('div');
    seg.className = 'seg';

    const thumb = document.createElement('span');
    thumb.className = 'seg-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    seg.appendChild(thumb);

    wrap.append(brand, seg);

    const catchupSepEl = document.createElement('span');
    catchupSepEl.className = 'catchup-sep';
    catchupSepEl.hidden = !this.onCatchup;

    const catchupBtn = document.createElement('button');
    catchupBtn.type = 'button';
    catchupBtn.className = 'catchup-btn';
    catchupBtn.textContent = t('pill_catchup');
    catchupBtn.title = t('pill_catchup_title');
    catchupBtn.hidden = !this.onCatchup;
    catchupBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.onCatchup?.();
    });

    wrap.append(catchupSepEl, catchupBtn);

    const offerCard = document.createElement('div');
    offerCard.className = 'offer-card';
    offerCard.setAttribute('role', 'region');
    offerCard.setAttribute('aria-label', t('pill_offer_aria'));
    offerCard.setAttribute('data-open', 'false');

    const offerLabelEl = document.createElement('span');
    offerLabelEl.className = 'offer-label';

    const makeOfferBtn = (): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'offer-btn';
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const chosen = (ev.currentTarget as HTMLButtonElement).dataset.lang as TargetLang | undefined;
        if (chosen) this.onSelectLang(chosen);
      });
      return btn;
    };

    const offerBtn0 = makeOfferBtn();
    const offerBtn1 = makeOfferBtn();

    const offerCloseBtn = document.createElement('button');
    offerCloseBtn.type = 'button';
    offerCloseBtn.className = 'offer-close';
    offerCloseBtn.setAttribute('aria-label', t('pill_offer_dismiss'));
    offerCloseBtn.title = t('pill_offer_dismiss');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '12');
    svg.setAttribute('height', '12');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const l1 = document.createElementNS(ns, 'line');
    l1.setAttribute('x1', '18');
    l1.setAttribute('y1', '6');
    l1.setAttribute('x2', '6');
    l1.setAttribute('y2', '18');
    const l2 = document.createElementNS(ns, 'line');
    l2.setAttribute('x1', '6');
    l2.setAttribute('y1', '6');
    l2.setAttribute('x2', '18');
    l2.setAttribute('y2', '18');
    svg.append(l1, l2);
    offerCloseBtn.appendChild(svg);
    offerCloseBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.onDismissOffer?.();
    });

    offerCard.append(offerLabelEl, offerBtn0, offerBtn1, offerCloseBtn);
    dock.append(wrap, offerCard);
    shadow.appendChild(dock);
    document.documentElement.appendChild(host);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver?.disconnect();
      this.resizeObserver = new ResizeObserver(() => {
        if (this.wrap?.getAttribute('data-hidden') === 'false') {
          syncSegmentedThumb(this.thumb, this.buttons.get(this.currentLang) ?? null, false);
        }
      });
      this.resizeObserver.observe(seg);
    }

    this.host = host;
    this.dock = dock;
    this.wrap = wrap;
    this.brandTextEl = brandText;
    this.segEl = seg;
    this.catchupSepEl = catchupSepEl;
    this.catchupBtn = catchupBtn;
    this.offerCard = offerCard;
    this.offerLabelEl = offerLabelEl;
    this.offerSlotBtns = [offerBtn0, offerBtn1];
    this.offerCloseBtn = offerCloseBtn;
    this.thumb = thumb;
    this.renderedSegSig = '';
    this.renderedOfferSig = '';
    this.syncSegmentedButtons(['en', 'id']);
    this.syncOfferButtons(['en', 'id']);
  }

  private syncSegmentedButtons(slots: [ActiveTargetLang, ActiveTargetLang]): void {
    if (!this.segEl || !this.thumb) return;
    const sig = `${getActiveUiLocale()}:${slots[0]}:${slots[1]}`;
    if (sig === this.renderedSegSig && this.buttons.size === 3) return;
    this.renderedSegSig = sig;

    const items: Array<{ lang: TargetLang; label: string; title: string }> = [
      { lang: 'off', label: t('pill_original'), title: t('pill_original_title') },
      {
        lang: slots[0],
        label: getTargetLangShort(slots[0]),
        title: t('pill_lang_title', { lang: getTargetLangOptionLabel(slots[0]) }),
      },
      {
        lang: slots[1],
        label: getTargetLangShort(slots[1]),
        title: t('pill_lang_title', { lang: getTargetLangOptionLabel(slots[1]) }),
      },
    ];

    this.segEl.replaceChildren(this.thumb);
    this.buttons.clear();
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.textContent = item.label;
      btn.title = item.title;
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.onSelectLang(item.lang);
      });
      this.buttons.set(item.lang, btn);
      this.segEl.appendChild(btn);
    }
  }

  private syncOfferButtons(quick: [ActiveTargetLang, ActiveTargetLang]): void {
    if (this.offerSlotBtns.length < 2) return;
    const sig = `${getActiveUiLocale()}:${quick[0]}:${quick[1]}`;
    if (sig === this.renderedOfferSig) return;
    this.renderedOfferSig = sig;
    quick.forEach((lang, idx) => {
      const btn = this.offerSlotBtns[idx];
      if (!btn) return;
      btn.dataset.lang = lang;
      btn.textContent = getTargetLangShort(lang);
      btn.setAttribute('aria-label', t('pill_offer_enable_aria', { lang: getTargetLangOptionLabel(lang) }));
    });
  }

  update(state: ChatPillState): void {
    if (!state.visible) {
      this.wasVisible = false;
      if (this.wrap) {
        this.wrap.setAttribute('data-hidden', 'true');
        this.wrap.setAttribute('data-translating', 'false');
      }
      if (this.offerCard) {
        this.offerCard.setAttribute('data-open', 'false');
      }
      return;
    }

    this.ensureMounted();
    if (!this.wrap || !this.dock) return;

    const quick = normalizeQuickLangs(state.quickLangs);
    const segSlots: [ActiveTargetLang, ActiveTargetLang] =
      state.targetLang !== 'off' && state.targetLang !== quick[0] && state.targetLang !== quick[1]
        ? [quick[0], state.targetLang]
        : quick;
    this.syncSegmentedButtons(segSlots);
    this.syncOfferButtons(quick);

    const animateThumb = this.wasVisible && this.currentLang !== state.targetLang;
    this.wasVisible = true;
    this.currentLang = state.targetLang;

    const theme = state.dark ? 'dark' : 'light';
    this.dock.setAttribute('data-theme', theme);
    this.dock.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');
    if (typeof state.rightOffsetPx === 'number' && Number.isFinite(state.rightOffsetPx)) {
      this.dock.style.right = `${Math.max(12, Math.round(state.rightOffsetPx))}px`;
    } else {
      this.dock.style.right = '18px';
    }
    this.wrap.setAttribute('data-hidden', 'false');
    this.wrap.setAttribute('data-theme', theme);
    this.wrap.setAttribute('data-active', state.targetLang !== 'off' ? 'true' : 'false');
    this.wrap.setAttribute('data-translating', state.translating ? 'true' : 'false');
    this.wrap.setAttribute('aria-label', t('pill_aria'));
    this.wrap.setAttribute('title', t('pill_tooltip', { title: state.chatTitle }));
    if (this.brandTextEl) {
      this.brandTextEl.textContent = state.brandLabel || 'CG';
    }
    if (this.catchupBtn && this.catchupSepEl) {
      const showCatchup = Boolean(this.onCatchup && state.showCatchup !== false);
      this.catchupBtn.textContent = t('pill_catchup');
      this.catchupBtn.title = t('pill_catchup_title');
      this.catchupBtn.hidden = !showCatchup;
      this.catchupSepEl.hidden = !showCatchup;
    }

    if (this.offerCard && this.offerLabelEl) {
      this.offerCard.setAttribute('aria-label', t('pill_offer_aria'));
      if (this.offerCloseBtn) {
        const dismissLabel = t('pill_offer_dismiss');
        this.offerCloseBtn.setAttribute('aria-label', dismissLabel);
        this.offerCloseBtn.title = dismissLabel;
      }
      if (state.autoOffer && state.targetLang === 'off') {
        this.offerLabelEl.textContent = state.autoOffer.label;
        this.offerCard.setAttribute('data-open', 'true');
      } else {
        this.offerCard.setAttribute('data-open', 'false');
      }
    }

    for (const [lang, btn] of this.buttons.entries()) {
      btn.setAttribute('aria-pressed', lang === state.targetLang ? 'true' : 'false');
    }

    const activeBtn = this.buttons.get(state.targetLang) ?? null;
    syncSegmentedThumb(this.thumb, activeBtn, animateThumb);
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.host?.remove();
    this.host = null;
    this.dock = null;
    this.wrap = null;
    this.brandTextEl = null;
    this.segEl = null;
    this.catchupSepEl = null;
    this.catchupBtn = null;
    this.offerCard = null;
    this.offerLabelEl = null;
    this.offerSlotBtns = [];
    this.offerCloseBtn = null;
    this.thumb = null;
    this.renderedSegSig = '';
    this.renderedOfferSig = '';
    this.wasVisible = false;
    this.buttons.clear();
  }
}
