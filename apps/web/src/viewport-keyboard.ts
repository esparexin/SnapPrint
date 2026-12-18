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

export function revealElementInVisualViewport(
  el: HTMLElement | null,
  ignoreStickyOverlay = false
): boolean {
  if (!el || typeof window === 'undefined') return false;
  const vv = window.visualViewport;
  const vvTop = vv?.offsetTop ?? 0;
  const vvBottom = vvTop + (vv?.height ?? window.innerHeight);
  const stickyEl = ignoreStickyOverlay
    ? null
    : document.querySelector<HTMLElement>('.sf-sticky-bar');
  const stickyRect =
    stickyEl && getComputedStyle(stickyEl).display !== 'none'
      ? stickyEl.getBoundingClientRect()
      : null;
  const effectiveBottom =
    stickyRect && stickyRect.height > 0 && stickyRect.top < vvBottom
      ? Math.min(vvBottom, stickyRect.top)
      : vvBottom;

  const rect = el.getBoundingClientRect();
  const ancestor = findScrollableAncestor(el);
  const aRect = ancestor?.getBoundingClientRect();
  const delta = computeMinimalRevealScrollDelta({
    rectTop: rect.top,
    rectBottom: rect.bottom,
    viewportTop: aRect ? Math.max(vvTop, aRect.top) : vvTop,
    viewportBottom: aRect ? Math.min(effectiveBottom, aRect.bottom) : effectiveBottom,
  });
  if (Math.abs(delta) < 1) return false;
  if (ancestor) ancestor.scrollTop += delta;
  else window.scrollBy(0, delta);
  return true;
}
