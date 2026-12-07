/**
 * Temporarily suppresses CSS transitions during OS theme changes so surfaces
 * snap cleanly instead of smearing across light and dark palettes.
 */
export function installThemeTransitionSuppressor(): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = (): void => {
    const parent = document.head ?? document.documentElement;
    if (!parent) return;

    const style = document.createElement('style');
    style.textContent = '*,*::before,*::after{transition:none !important}';
    parent.appendChild(style);

    // Force style recalculation while transitions are suppressed.
    void document.documentElement.offsetHeight;

    const cleanup = () => style.remove();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(cleanup));
    } else {
      setTimeout(cleanup, 0);
    }
  };

  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }
  return () => {};
}

/**
 * Positions a sliding segmented-control thumb over the active button.
 * Skips animation when `animate` is false so initial renders never sweep across.
 */
export function syncSegmentedThumb(
  thumb: HTMLElement | null,
  activeBtn: HTMLElement | null,
  animate: boolean,
): void {
  const container = thumb?.parentElement ?? null;
  if (!thumb || !activeBtn || activeBtn.offsetWidth <= 0) {
    container?.removeAttribute('data-thumb-ready');
    if (thumb) {
      thumb.style.opacity = '0';
      thumb.removeAttribute('data-ready');
    }
    return;
  }

  const x = activeBtn.offsetLeft;
  const y = activeBtn.offsetTop;
  const w = activeBtn.offsetWidth;
  const h = activeBtn.offsetHeight;

  if (!animate) {
    thumb.setAttribute('data-ready', 'false');
  } else {
    thumb.setAttribute('data-ready', 'true');
  }

  thumb.style.width = `${w}px`;
  if (h > 0) {
    thumb.style.height = `${h}px`;
    thumb.style.top = `${y}px`;
  }
  thumb.style.transform = `translate3d(${x}px, 0, 0)`;
  thumb.style.opacity = '1';
  container?.setAttribute('data-thumb-ready', 'true');

  if (!animate) {
    void thumb.offsetWidth;
    const enableTransition = () => {
      if (thumb.isConnected) {
        thumb.setAttribute('data-ready', 'true');
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(enableTransition);
    } else {
      enableTransition();
    }
  }
}
