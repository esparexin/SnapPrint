const TEXT_ENTRY_TYPES = new Set(['text', 'tel', 'search', 'email', 'url', 'password', 'number']);
const VISUAL_VIEWPORT_SHRINK_RATIO = 0.15;
const COARSE_BASELINE_SHRINK_RATIO = 0.18;
const PINCH_ZOOM_TOLERANCE = 1.05;
const DEFAULT_REVEAL_MARGIN_PX = 12;

export interface ViewportMetrics {
  isEditableFocused: boolean;
  layoutHeight: number;
  visualHeight: number;
  visualScale: number;
  baselineHeight: number;
  isCoarsePointer: boolean;
}

export function isTextEntryElement(el: Element | null | undefined): el is HTMLElement {
  if (!el || typeof (el as HTMLElement).tagName !== 'string') return false;
  const htmlEl = el as HTMLElement;
  if (htmlEl.isContentEditable) return true;
  const tag = htmlEl.tagName.toUpperCase();
  if (tag === 'TEXTAREA') {
    const ta = el as HTMLTextAreaElement;
    return !ta.readOnly && !ta.disabled;
  }
  if (tag === 'INPUT') {
    const input = el as HTMLInputElement;
    const type = (input.getAttribute('type') || input.type || 'text').toLowerCase();
    return TEXT_ENTRY_TYPES.has(type) && !input.readOnly && !input.disabled;
  }
  return false;
}

export function detectSoftwareKeyboardOpen(metrics: ViewportMetrics): boolean {
  if (!metrics.isEditableFocused || metrics.layoutHeight <= 0 || metrics.visualHeight <= 0) {
    return false;
  }
  const scale =
    Number.isFinite(metrics.visualScale) && metrics.visualScale > 0 ? metrics.visualScale : 1;
  const unscaledVisual =
    scale > PINCH_ZOOM_TOLERANCE ? metrics.visualHeight * scale : metrics.visualHeight;
  if (metrics.layoutHeight - unscaledVisual > metrics.layoutHeight * VISUAL_VIEWPORT_SHRINK_RATIO) {
    return true;
  }
  if (metrics.isCoarsePointer && metrics.baselineHeight > 0) {
    const shrunk = metrics.baselineHeight - Math.min(metrics.layoutHeight, unscaledVisual);
    if (shrunk > metrics.baselineHeight * COARSE_BASELINE_SHRINK_RATIO) {
      return true;
    }
  }
  return false;
}

export function computeMinimalRevealScrollDelta(params: {
  rectTop: number;
  rectBottom: number;
  viewportTop: number;
  viewportBottom: number;
  marginPx?: number;
}): number {
  const height = params.viewportBottom - params.viewportTop;
  if (height <= 0) return 0;
  const margin = Math.max(0, Math.min(params.marginPx ?? DEFAULT_REVEAL_MARGIN_PX, height * 0.2));
  const safeTop = params.viewportTop + margin;
  const safeBottom = params.viewportBottom - margin;
  if (safeBottom <= safeTop) return 0;
  if (params.rectTop >= safeTop && params.rectBottom <= safeBottom) return 0;
  if (params.rectBottom > safeBottom) {
    const maxDown = Math.max(0, params.rectTop - safeTop);
    return Math.min(params.rectBottom - safeBottom, maxDown);
  }
  return params.rectTop - safeTop;
}

function findScrollableAncestor(el: HTMLElement): HTMLElement | null {
  let parent = el.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style = getComputedStyle(parent);
    if (
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      parent.scrollHeight > parent.clientHeight
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

function isElementActuallyVisible(el: HTMLElement | null): DOMRect | null {
  if (!el) return null;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return null;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 ? rect : null;
}

export function resolveVisibleStickyBounds(params: {
  viewportTop: number;
  viewportBottom: number;
  topOverlayRect: DOMRect | null;
  bottomOverlayRect: DOMRect | null;
}): { effectiveTop: number; effectiveBottom: number } {
  let effectiveTop = params.viewportTop;
  let effectiveBottom = params.viewportBottom;
  if (
    params.topOverlayRect &&
    params.topOverlayRect.height > 0 &&
    params.topOverlayRect.top <= params.viewportTop + 2 &&
    params.topOverlayRect.bottom > effectiveTop &&
    params.topOverlayRect.bottom < effectiveBottom
  ) {
    effectiveTop = Math.max(effectiveTop, params.topOverlayRect.bottom);
  }
  if (
    params.bottomOverlayRect &&
    params.bottomOverlayRect.height > 0 &&
    params.bottomOverlayRect.top < effectiveBottom &&
    params.bottomOverlayRect.top > effectiveTop
  ) {
    effectiveBottom = Math.min(effectiveBottom, params.bottomOverlayRect.top);
  }
  return { effectiveTop, effectiveBottom };
}

export function revealElementInVisualViewport(el: HTMLElement | null): boolean {
  if (!el || typeof window === 'undefined') return false;
  const vv = window.visualViewport;
  const vvTop = vv?.offsetTop ?? 0;
  const vvBottom = vvTop + (vv?.height ?? window.innerHeight);
  const ancestor = findScrollableAncestor(el);
  const topRect = ancestor
    ? null
    : isElementActuallyVisible(document.querySelector<HTMLElement>('.portal-topbar'));
  const bottomRect = isElementActuallyVisible(
    document.querySelector<HTMLElement>('.sf-sticky-bar')
  );
  const { effectiveTop, effectiveBottom } = resolveVisibleStickyBounds({
    viewportTop: vvTop,
    viewportBottom: vvBottom,
    topOverlayRect: topRect,
    bottomOverlayRect: bottomRect,
  });

  const rect = el.getBoundingClientRect();
  const aRect = ancestor?.getBoundingClientRect();
  const delta = computeMinimalRevealScrollDelta({
    rectTop: rect.top,
    rectBottom: rect.bottom,
    viewportTop: aRect ? Math.max(effectiveTop, aRect.top) : effectiveTop,
    viewportBottom: aRect ? Math.min(effectiveBottom, aRect.bottom) : effectiveBottom,
  });
  if (Math.abs(delta) < 1) return false;
  if (ancestor) {
    if (typeof ancestor.scrollTo === 'function') {
      ancestor.scrollTo({ top: ancestor.scrollTop + delta, behavior: 'instant' as ScrollBehavior });
    } else {
      ancestor.scrollTop += delta;
    }
  } else if (typeof window.scrollBy === 'function') {
    window.scrollBy({ top: delta, left: 0, behavior: 'instant' as ScrollBehavior });
  }
  return true;
}
