import { getActiveUiLocale, isRtlUiLocale, t } from '../shared/i18n';
import { getTargetLangOptionLabel, getTargetLangShort, normalizeQuickLangs } from '../shared/languages';
import { syncSegmentedThumb } from '../shared/motion';
import type {
  ActiveTargetLang,
  PillAnchorX,
  PillAnchorY,
  SiteId,
  SitePillLayout,
  TargetLang,
} from '../shared/types';
import type { CatchupAnchor } from './catchup-panel';

const PILL_ID = 'tgtr-chat-pill';
const SVG_NS = 'http://www.w3.org/2000/svg';
export const PILL_MARGIN_PX = 12;

export function getDefaultSitePillLayout(siteId?: SiteId, rightOffsetPx?: number): SitePillLayout {
  const clampedRight =
    typeof rightOffsetPx === 'number' && Number.isFinite(rightOffsetPx)
      ? Math.max(PILL_MARGIN_PX, Math.round(rightOffsetPx))
      : 18;
  switch (siteId) {
    case 'threads':
      return {
        anchorX: 'right',
        anchorY: 'bottom',
        offsetX: 18,
        offsetY: 76,
        collapsed: false,
        customPosition: false,
      };
    case 'x':
      return {
        anchorX: 'right',
        anchorY: 'bottom',
        offsetX: 80,
        offsetY: 18,
        collapsed: false,
        customPosition: false,
      };
    case 'whatsapp':
      return {
        anchorX: 'right',
        anchorY: 'top',
        offsetX: clampedRight,
        offsetY: 68,
        collapsed: false,
        customPosition: false,
      };
    case 'discord':
      return {
        anchorX: 'right',
        anchorY: 'top',
        offsetX: clampedRight,
        offsetY: 60,
        collapsed: false,
        customPosition: false,
      };
    case 'github':
      return {
        anchorX: 'right',
        anchorY: 'bottom',
        offsetX: 18,
        offsetY: 18,
        collapsed: false,
        customPosition: false,
      };
    case 'telegram':
    default:
      return {
        anchorX: 'right',
        anchorY: 'top',
        offsetX: clampedRight,
        offsetY: 64,
        collapsed: false,
        customPosition: false,
      };
  }
}

export function resolveEffectivePillLayout(params: {
  siteId?: SiteId;
  layout?: SitePillLayout | null;
  rightOffsetPx?: number;
  viewportWidth: number;
  viewportHeight: number;
  pillWidth?: number;
  pillHeight?: number;
}): SitePillLayout {
  const def = getDefaultSitePillLayout(params.siteId, params.rightOffsetPx);
  const saved = params.layout;
  const useCustom = Boolean(saved?.customPosition);
  const anchorX: PillAnchorX = useCustom && saved ? saved.anchorX : def.anchorX;
  const anchorY: PillAnchorY = useCustom && saved ? saved.anchorY : def.anchorY;
  const rawOffsetX = useCustom && saved ? saved.offsetX : def.offsetX;
  const rawOffsetY = useCustom && saved ? saved.offsetY : def.offsetY;
  const collapsed = saved?.collapsed !== undefined ? Boolean(saved.collapsed) : Boolean(def.collapsed);

  const vw = params.viewportWidth > 0 ? params.viewportWidth : 1280;
  const vh = params.viewportHeight > 0 ? params.viewportHeight : 800;
  const pillW =
    params.pillWidth && params.pillWidth > 0 ? Math.round(params.pillWidth) : collapsed ? 96 : 260;
  const pillH = params.pillHeight && params.pillHeight > 0 ? Math.round(params.pillHeight) : 36;

  const maxOffsetX = Math.max(PILL_MARGIN_PX, vw - pillW - PILL_MARGIN_PX);
  const maxOffsetY = Math.max(PILL_MARGIN_PX, vh - pillH - PILL_MARGIN_PX);

  return {
    anchorX,
    anchorY,
    offsetX: Math.min(maxOffsetX, Math.max(PILL_MARGIN_PX, Math.round(rawOffsetX))),
    offsetY: Math.min(maxOffsetY, Math.max(PILL_MARGIN_PX, Math.round(rawOffsetY))),
    collapsed,
    customPosition: useCustom,
  };
}

export function computeDraggedPillLayout(params: {
  left: number;
  top: number;
  pillWidth: number;
  pillHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  collapsed?: boolean;
}): SitePillLayout {
  const vw = params.viewportWidth > 0 ? params.viewportWidth : 1280;
  const vh = params.viewportHeight > 0 ? params.viewportHeight : 800;
  const pillW = params.pillWidth > 0 ? params.pillWidth : params.collapsed ? 96 : 260;
  const pillH = params.pillHeight > 0 ? params.pillHeight : 36;

  const maxLeft = Math.max(PILL_MARGIN_PX, vw - pillW - PILL_MARGIN_PX);
  const maxTop = Math.max(PILL_MARGIN_PX, vh - pillH - PILL_MARGIN_PX);
  const clampedLeft = Math.min(maxLeft, Math.max(PILL_MARGIN_PX, Math.round(params.left)));
  const clampedTop = Math.min(maxTop, Math.max(PILL_MARGIN_PX, Math.round(params.top)));

  const centerX = clampedLeft + pillW / 2;
  const centerY = clampedTop + pillH / 2;
  const anchorX: PillAnchorX = centerX <= vw / 2 ? 'left' : 'right';
  const anchorY: PillAnchorY = centerY <= vh / 2 ? 'top' : 'bottom';

  const offsetX =
    anchorX === 'left'
      ? Math.max(PILL_MARGIN_PX, clampedLeft)
      : Math.max(PILL_MARGIN_PX, Math.round(vw - (clampedLeft + pillW)));
  const offsetY =
    anchorY === 'top'
      ? Math.max(PILL_MARGIN_PX, clampedTop)
      : Math.max(PILL_MARGIN_PX, Math.round(vh - (clampedTop + pillH)));

  return {
    anchorX,
    anchorY,
    offsetX,
    offsetY,
    collapsed: Boolean(params.collapsed),
    customPosition: true,
  };
}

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

.dock[data-anchor-x="left"] {
  align-items: flex-start;
}

.dock[data-anchor-x="right"] {
  align-items: flex-end;
}

.dock[data-anchor-y="top"] {
  flex-direction: column;
}

.dock[data-anchor-y="bottom"] {
  flex-direction: column-reverse;
}

.dock[data-dragging="true"] .wrap,
.dock[data-dragging="true"] .offer-card {
  transition: none !important;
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
  gap: 5px;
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

.wrap[data-collapsed="true"] {
  gap: 4px;
  padding: 3px 4px;
}

.wrap[data-collapsed="true"] .seg,
.wrap[data-collapsed="true"] .catchup-sep,
.wrap[data-collapsed="true"] .catchup-btn {
  display: none;
}

@media (prefers-reduced-motion: no-preference) {
  .wrap {
    transform: translate3d(0, -6px, 0) scale(0.97);
  }
  .dock[data-anchor-y="bottom"] .wrap {
    transform: translate3d(0, 6px, 0) scale(0.97);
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
    .dock[data-anchor-y="bottom"] .wrap[data-hidden="false"] {
      transform: translate3d(0, 6px, 0) scale(0.97);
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
  .dock[data-anchor-y="bottom"] .offer-card {
    transform: translate3d(0, 4px, 0) scale(0.97);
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
    .dock[data-anchor-y="bottom"] .offer-card[data-open="true"] {
      transform: translate3d(0, 4px, 0) scale(0.97);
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
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  padding: 0 5px 0 4px;
  border-radius: 7px;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  cursor: grab;
  touch-action: none;
  user-select: none;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, color 140ms ease-out;
}

.brand:active,
.dock[data-dragging="true"] .brand {
  cursor: grabbing;
}

@media (hover: hover) {
  .brand:hover {
    background: var(--seg-hover);
    color: var(--fg);
  }
}

.brand:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 1px;
}

.grip {
  flex-shrink: 0;
  opacity: 0.45;
  transition: opacity 140ms ease-out;
}

@media (hover: hover) {
  .brand:hover .grip {
    opacity: 0.85;
  }
}

.mini-lang {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--active-bg);
  color: var(--active-fg);
  font-size: 10px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: 0.02em;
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

.collapse-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  flex-shrink: 0;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease-out, color 140ms ease-out, scale 150ms ease-out;
}

@media (hover: hover) {
  .collapse-btn:hover {
    background: var(--seg-hover);
    color: var(--fg);
  }
}

.collapse-btn:active {
  scale: 0.96;
}

.collapse-btn:focus-visible {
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
  siteId?: SiteId;
  layout?: SitePillLayout | null;
}

export class FloatingChatPill {
  private host: HTMLDivElement | null = null;
  private dock: HTMLDivElement | null = null;
  private wrap: HTMLDivElement | null = null;
  private brandBtn: HTMLButtonElement | null = null;
  private brandTextEl: HTMLSpanElement | null = null;
  private miniLangEl: HTMLSpanElement | null = null;
  private segEl: HTMLDivElement | null = null;
  private catchupSepEl: HTMLSpanElement | null = null;
  private catchupBtn: HTMLButtonElement | null = null;
  private collapseBtn: HTMLButtonElement | null = null;
  private collapseSvgPath: SVGPathElement | null = null;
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
  private currentSiteId: SiteId | undefined;
  private currentRightOffsetPx: number | undefined;
  private currentBrandLabel: string | undefined;
  private currentAutoOffer: { label: string } | null = null;
  private localLayout: SitePillLayout | null = null;
  private effectiveLayout: SitePillLayout = getDefaultSitePillLayout();
  private suppressNextBrandClick = false;
  private activeDragCleanup: (() => void) | null = null;

  constructor(
    private readonly onSelectLang: (lang: TargetLang) => void,
    private readonly onDismissOffer?: () => void,
    private readonly onCatchup?: () => void,
    private readonly onLayoutChange?: (next: SitePillLayout | null) => void,
  ) {}

  private getDockMeasuredOrEstimatedRect(): { left: number; top: number; width: number; height: number } {
    const rect = this.dock?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 800 : 800;
    const w = this.effectiveLayout.collapsed ? 96 : 260;
    const h = 36;
    const left =
      this.effectiveLayout.anchorX === 'left'
        ? this.effectiveLayout.offsetX
        : Math.max(PILL_MARGIN_PX, vw - this.effectiveLayout.offsetX - w);
    const top =
      this.effectiveLayout.anchorY === 'top'
        ? this.effectiveLayout.offsetY
        : Math.max(PILL_MARGIN_PX, vh - this.effectiveLayout.offsetY - h);
    return { left, top, width: w, height: h };
  }

  private getWrapDimensions(): { width: number; height: number } {
    const rect = this.wrap?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return { width: rect.width, height: rect.height };
    }
    return {
      width: this.effectiveLayout.collapsed ? 96 : 260,
      height: 36,
    };
  }

  private applyDockPosition(layout: SitePillLayout): void {
    this.effectiveLayout = layout;
    if (!this.dock) return;
    this.dock.setAttribute('data-anchor-x', layout.anchorX);
    this.dock.setAttribute('data-anchor-y', layout.anchorY);
    if (layout.anchorX === 'left') {
      this.dock.style.left = `${layout.offsetX}px`;
      this.dock.style.right = 'auto';
    } else {
      this.dock.style.right = `${layout.offsetX}px`;
      this.dock.style.left = 'auto';
    }
    if (layout.anchorY === 'top') {
      this.dock.style.top = `${layout.offsetY}px`;
      this.dock.style.bottom = 'auto';
    } else {
      this.dock.style.bottom = `${layout.offsetY}px`;
      this.dock.style.top = 'auto';
    }
  }

  private syncCollapsedUi(): void {
    if (!this.wrap) return;
    const collapsed = Boolean(this.effectiveLayout.collapsed);
    this.wrap.setAttribute('data-collapsed', collapsed ? 'true' : 'false');

    if (this.brandTextEl) {
      this.brandTextEl.textContent = collapsed ? 'CG' : (this.currentBrandLabel || 'CG');
    }
    if (this.miniLangEl) {
      const showMini = collapsed && this.currentLang !== 'off';
      this.miniLangEl.hidden = !showMini;
      this.miniLangEl.textContent = showMini ? getTargetLangShort(this.currentLang) : '';
    }
    if (this.collapseBtn) {
      const title = collapsed ? t('pill_expand_title') : t('pill_minimize_title');
      this.collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      this.collapseBtn.setAttribute('aria-label', title);
      this.collapseBtn.title = title;
    }
    if (this.collapseSvgPath) {
      this.collapseSvgPath.setAttribute('d', collapsed ? 'M8 10l4 4 4-4' : 'M7 12h10');
    }
    if (this.offerCard) {
      const shouldShowOffer = Boolean(!collapsed && this.currentAutoOffer && this.currentLang === 'off');
      this.offerCard.setAttribute('data-open', shouldShowOffer ? 'true' : 'false');
    }
    if (this.brandBtn) {
      this.brandBtn.title = t('pill_drag_title');
      this.brandBtn.setAttribute('aria-label', t('pill_drag_aria'));
    }
  }

  private resolveAndApplyCurrentLayout(): void {
    const dims = this.getWrapDimensions();
    const resolved = resolveEffectivePillLayout({
      siteId: this.currentSiteId,
      layout: this.localLayout,
      rightOffsetPx: this.currentRightOffsetPx,
      viewportWidth: typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280,
      viewportHeight: typeof window !== 'undefined' ? window.innerHeight || 800 : 800,
      pillWidth: dims.width,
      pillHeight: dims.height,
    });
    this.applyDockPosition(resolved);
    this.syncCollapsedUi();
  }

  private commitLayout(next: SitePillLayout | null): void {
    this.localLayout = next;
    this.resolveAndApplyCurrentLayout();
    if (!this.effectiveLayout.collapsed) {
      const activeBtn = this.buttons.get(this.currentLang) ?? null;
      syncSegmentedThumb(this.thumb, activeBtn, false);
    }
    this.onLayoutChange?.(next);
  }

  private setCollapsed(nextCollapsed: boolean): void {
    const base = getDefaultSitePillLayout(this.currentSiteId, this.currentRightOffsetPx);
    const keepCustom = Boolean(this.localLayout?.customPosition);
    const next: SitePillLayout | null = keepCustom
      ? {
          ...(this.localLayout ?? this.effectiveLayout),
          collapsed: nextCollapsed,
          customPosition: true,
        }
      : nextCollapsed
        ? {
            ...base,
            collapsed: true,
            customPosition: false,
          }
        : null;
    this.commitLayout(next);
  }

  private resetPosition(): void {
    const base = getDefaultSitePillLayout(this.currentSiteId, this.currentRightOffsetPx);
    const next: SitePillLayout | null = this.effectiveLayout.collapsed
      ? { ...base, collapsed: true, customPosition: false }
      : null;
    this.commitLayout(next);
  }

  private nudgeOrCyclePosition(ev: KeyboardEvent): void {
    const key = ev.key;
    const isArrow =
      key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown';

    if (key === 'Home') {
      ev.preventDefault();
      ev.stopPropagation();
      this.resetPosition();
      return;
    }

    if (key === 'Enter' || key === ' ') {
      ev.preventDefault();
      ev.stopPropagation();
      if (this.effectiveLayout.collapsed) {
        this.setCollapsed(false);
        return;
      }
      const vw = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight || 800 : 800;
      const { width, height } = this.getWrapDimensions();
      const corners: Array<[PillAnchorX, PillAnchorY]> = [
        ['right', 'top'],
        ['right', 'bottom'],
        ['left', 'bottom'],
        ['left', 'top'],
      ];
      const curIdx = corners.findIndex(
        ([x, y]) => x === this.effectiveLayout.anchorX && y === this.effectiveLayout.anchorY,
      );
      const [nextX, nextY] = corners[(curIdx + 1) % corners.length]!;
      const left = nextX === 'left' ? 18 : Math.max(PILL_MARGIN_PX, vw - width - 18);
      const top = nextY === 'top' ? 64 : Math.max(PILL_MARGIN_PX, vh - height - 24);
      const next = computeDraggedPillLayout({
        left,
        top,
        pillWidth: width,
        pillHeight: height,
        viewportWidth: vw,
        viewportHeight: vh,
        collapsed: false,
      });
      this.commitLayout(next);
      return;
    }

    if (!isArrow) return;
    ev.preventDefault();
    ev.stopPropagation();
    const step = ev.shiftKey ? 72 : 24;
    const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
    const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
    const vw = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 800 : 800;
    const { left, top } = this.getDockMeasuredOrEstimatedRect();
    const { width, height } = this.getWrapDimensions();
    const next = computeDraggedPillLayout({
      left: left + dx,
      top: top + dy,
      pillWidth: width,
      pillHeight: height,
      viewportWidth: vw,
      viewportHeight: vh,
      collapsed: Boolean(this.effectiveLayout.collapsed),
    });
    this.commitLayout(next);
  }

  private startPointerDrag(ev: PointerEvent, handleEl: HTMLButtonElement): void {
    if (ev.button !== 0 || !this.dock) return;
    ev.stopPropagation();

    this.activeDragCleanup?.();

    const startX = ev.clientX;
    const startY = ev.clientY;
    const startRect = this.getDockMeasuredOrEstimatedRect();
    const wrapDims = this.getWrapDimensions();
    const pillW = Math.max(wrapDims.width, startRect.width);
    const pillH = Math.max(wrapDims.height, startRect.height);
    let dragging = false;
    let latestLeft = startRect.left;
    let latestTop = startRect.top;

    const cleanup = (): void => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      try {
        handleEl.releasePointerCapture?.(ev.pointerId);
      } catch {
        // Ignore capture release failures in tests/older browsers.
      }
      if (this.dock) {
        this.dock.removeAttribute('data-dragging');
      }
      if (this.activeDragCleanup === cleanup) {
        this.activeDragCleanup = null;
      }
    };

    const onMove = (moveEv: PointerEvent): void => {
      if (!this.dock) {
        cleanup();
        return;
      }
      const dx = moveEv.clientX - startX;
      const dy = moveEv.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) < 5) {
        return;
      }
      if (!dragging) {
        dragging = true;
        this.dock.setAttribute('data-dragging', 'true');
        try {
          handleEl.setPointerCapture?.(ev.pointerId);
        } catch {
          // Safe fallback when pointer capture is unavailable.
        }
      }

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      const maxLeft = Math.max(PILL_MARGIN_PX, vw - pillW - PILL_MARGIN_PX);
      const maxTop = Math.max(PILL_MARGIN_PX, vh - pillH - PILL_MARGIN_PX);
      latestLeft = Math.min(maxLeft, Math.max(PILL_MARGIN_PX, Math.round(startRect.left + dx)));
      latestTop = Math.min(maxTop, Math.max(PILL_MARGIN_PX, Math.round(startRect.top + dy)));

      this.dock.style.left = `${latestLeft}px`;
      this.dock.style.top = `${latestTop}px`;
      this.dock.style.right = 'auto';
      this.dock.style.bottom = 'auto';
    };

    const onEnd = (): void => {
      const wasDragging = dragging;
      cleanup();
      if (!wasDragging) return;

      this.suppressNextBrandClick = true;
      window.setTimeout(() => {
        this.suppressNextBrandClick = false;
      }, 0);

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      const next = computeDraggedPillLayout({
        left: latestLeft,
        top: latestTop,
        pillWidth: pillW,
        pillHeight: pillH,
        viewportWidth: vw,
        viewportHeight: vh,
        collapsed: Boolean(this.effectiveLayout.collapsed),
      });
      this.commitLayout(next);
    };

    this.activeDragCleanup = cleanup;
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onEnd, true);
    window.addEventListener('pointercancel', onEnd, true);
  }

  getAnchorForCatchup(): CatchupAnchor {
    const dims = this.getWrapDimensions();
    return {
      anchorX: this.effectiveLayout.anchorX,
      anchorY: this.effectiveLayout.anchorY,
      offsetX: this.effectiveLayout.offsetX,
      offsetY: this.effectiveLayout.offsetY,
      pillHeight: dims.height,
    };
  }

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
    dock.setAttribute('data-anchor-x', 'right');
    dock.setAttribute('data-anchor-y', 'top');
    dock.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');

    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', t('pill_aria'));
    wrap.setAttribute('data-hidden', 'true');
    wrap.setAttribute('data-translating', 'false');
    wrap.setAttribute('data-collapsed', 'false');

    const brandBtn = document.createElement('button');
    brandBtn.type = 'button';
    brandBtn.className = 'brand';
    brandBtn.title = t('pill_drag_title');
    brandBtn.setAttribute('aria-label', t('pill_drag_aria'));

    const gripSvg = document.createElementNS(SVG_NS, 'svg');
    gripSvg.setAttribute('class', 'grip');
    gripSvg.setAttribute('width', '8');
    gripSvg.setAttribute('height', '12');
    gripSvg.setAttribute('viewBox', '0 0 8 12');
    gripSvg.setAttribute('fill', 'currentColor');
    gripSvg.setAttribute('aria-hidden', 'true');
    const dots: ReadonlyArray<readonly [string, string]> = [
      ['2', '2'],
      ['6', '2'],
      ['2', '6'],
      ['6', '6'],
      ['2', '10'],
      ['6', '10'],
    ];
    for (const [cx, cy] of dots) {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', cx);
      c.setAttribute('cy', cy);
      c.setAttribute('r', '1');
      gripSvg.appendChild(c);
    }

    const dotSlot = document.createElement('span');
    dotSlot.className = 'dot-slot';
    dotSlot.setAttribute('aria-hidden', 'true');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dotSlot.appendChild(dot);

    const brandText = document.createElement('span');
    brandText.textContent = 'CG';

    const miniLang = document.createElement('span');
    miniLang.className = 'mini-lang';
    miniLang.hidden = true;

    brandBtn.append(gripSvg, dotSlot, brandText, miniLang);
    brandBtn.addEventListener('pointerdown', (ev) => this.startPointerDrag(ev, brandBtn));
    brandBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (this.suppressNextBrandClick) return;
      if (this.effectiveLayout.collapsed) {
        this.setCollapsed(false);
      }
    });
    brandBtn.addEventListener('dblclick', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.resetPosition();
    });
    brandBtn.addEventListener('keydown', (ev) => this.nudgeOrCyclePosition(ev));

    const seg = document.createElement('div');
    seg.className = 'seg';

    const thumb = document.createElement('span');
    thumb.className = 'seg-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    seg.appendChild(thumb);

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

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.className = 'collapse-btn';
    collapseBtn.setAttribute('aria-expanded', 'true');
    collapseBtn.setAttribute('aria-label', t('pill_minimize_title'));
    collapseBtn.title = t('pill_minimize_title');
    const collapseSvg = document.createElementNS(SVG_NS, 'svg');
    collapseSvg.setAttribute('width', '12');
    collapseSvg.setAttribute('height', '12');
    collapseSvg.setAttribute('viewBox', '0 0 24 24');
    collapseSvg.setAttribute('fill', 'none');
    collapseSvg.setAttribute('stroke', 'currentColor');
    collapseSvg.setAttribute('stroke-width', '2.2');
    collapseSvg.setAttribute('stroke-linecap', 'round');
    collapseSvg.setAttribute('stroke-linejoin', 'round');
    collapseSvg.setAttribute('aria-hidden', 'true');
    const collapsePath = document.createElementNS(SVG_NS, 'path');
    collapsePath.setAttribute('d', 'M7 12h10');
    collapseSvg.appendChild(collapsePath);
    collapseBtn.appendChild(collapseSvg);
    collapseBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.setCollapsed(!this.effectiveLayout.collapsed);
    });

    wrap.append(brandBtn, seg, catchupSepEl, catchupBtn, collapseBtn);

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
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '12');
    svg.setAttribute('height', '12');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const l1 = document.createElementNS(SVG_NS, 'line');
    l1.setAttribute('x1', '18');
    l1.setAttribute('y1', '6');
    l1.setAttribute('x2', '6');
    l1.setAttribute('y2', '18');
    const l2 = document.createElementNS(SVG_NS, 'line');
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
        if (
          this.wrap?.getAttribute('data-hidden') === 'false' &&
          this.dock?.getAttribute('data-dragging') !== 'true'
        ) {
          this.resolveAndApplyCurrentLayout();
          if (!this.effectiveLayout.collapsed) {
            syncSegmentedThumb(this.thumb, this.buttons.get(this.currentLang) ?? null, false);
          }
        }
      });
      this.resizeObserver.observe(wrap);
    }

    this.host = host;
    this.dock = dock;
    this.wrap = wrap;
    this.brandBtn = brandBtn;
    this.brandTextEl = brandText;
    this.miniLangEl = miniLang;
    this.segEl = seg;
    this.catchupSepEl = catchupSepEl;
    this.catchupBtn = catchupBtn;
    this.collapseBtn = collapseBtn;
    this.collapseSvgPath = collapsePath;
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
    this.currentSiteId = state.siteId;
    this.currentRightOffsetPx = state.rightOffsetPx;
    this.currentBrandLabel = state.brandLabel;
    this.currentAutoOffer = state.autoOffer ?? null;
    if ('layout' in state && state.layout !== undefined) {
      this.localLayout = state.layout;
    }

    const theme = state.dark ? 'dark' : 'light';
    this.dock.setAttribute('data-theme', theme);
    this.dock.setAttribute('dir', isRtlUiLocale() ? 'rtl' : 'ltr');

    this.wrap.setAttribute('data-hidden', 'false');
    this.wrap.setAttribute('data-theme', theme);
    this.wrap.setAttribute('data-active', state.targetLang !== 'off' ? 'true' : 'false');
    this.wrap.setAttribute('data-translating', state.translating ? 'true' : 'false');
    this.wrap.setAttribute('aria-label', t('pill_aria'));
    this.wrap.setAttribute('title', t('pill_tooltip', { title: state.chatTitle }));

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
      }
    }

    for (const [lang, btn] of this.buttons.entries()) {
      btn.setAttribute('aria-pressed', lang === state.targetLang ? 'true' : 'false');
    }

    this.resolveAndApplyCurrentLayout();

    if (!this.effectiveLayout.collapsed) {
      const activeBtn = this.buttons.get(state.targetLang) ?? null;
      syncSegmentedThumb(this.thumb, activeBtn, animateThumb);
    }
  }

  destroy(): void {
    this.activeDragCleanup?.();
    this.activeDragCleanup = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.host?.remove();
    this.host = null;
    this.dock = null;
    this.wrap = null;
    this.brandBtn = null;
    this.brandTextEl = null;
    this.miniLangEl = null;
    this.segEl = null;
    this.catchupSepEl = null;
    this.catchupBtn = null;
    this.collapseBtn = null;
    this.collapseSvgPath = null;
    this.offerCard = null;
    this.offerLabelEl = null;
    this.offerSlotBtns = [];
    this.offerCloseBtn = null;
    this.thumb = null;
    this.renderedSegSig = '';
    this.renderedOfferSig = '';
    this.wasVisible = false;
    this.localLayout = null;
    this.buttons.clear();
  }
}
