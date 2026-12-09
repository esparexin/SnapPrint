export interface SlideToPayProps {
  amountFormatted: string;
  enableCounter?: boolean;
  enableOnline?: boolean;
  onSelectCash: () => void;
  onSelectOnline?: () => void;
  loading?: boolean;
  disabled?: boolean;
  resetKey?: number;
}

export interface SlideVisualElements {
  handle: HTMLButtonElement | null;
  left: HTMLDivElement | null;
  right: HTMLDivElement | null;
  single: HTMLDivElement | null;
}

export const calcSlideMaxDist = (width: number, enableOnline: boolean) =>
  enableOnline ? Math.max(40, (width - 52) / 2) : Math.max(40, width - 58);

export function applySlideTrackVisuals(
  els: SlideVisualElements,
  dx: number,
  maxDist: number,
  enableOnline: boolean,
  animated: boolean,
  reducedMotion: boolean
) {
  if (els.handle) {
    els.handle.style.transition =
      animated && !reducedMotion ? 'transform 0.2s cubic-bezier(0.2, 0.9, 0.3, 1)' : 'none';
    els.handle.style.transform = `translate3d(${dx}px, 0, 0)`;
    els.handle.setAttribute('aria-valuenow', String(Math.round((dx / maxDist) * 100)));
  }
  const ratio = Math.min(1, Math.abs(dx) / (maxDist * 0.75));
  if (enableOnline && els.left && els.right) {
    els.left.style.transition = 'none';
    els.right.style.transition = 'none';
    els.right.style.opacity = dx < 0 ? `${1 - ratio}` : '1';
    els.left.style.opacity = dx > 0 ? `${1 - ratio}` : '1';
  } else if (els.single) {
    els.single.style.transition = 'none';
    els.single.style.opacity = `${Math.max(0.2, 1 - ratio * 0.8)}`;
  }
}

export function resetTrackVisuals(els: SlideVisualElements, reducedMotion: boolean) {
  const dur = reducedMotion ? '0s' : '0.25s';
  if (els.handle) {
    els.handle.style.transition = `transform ${dur} cubic-bezier(0.2, 0.9, 0.3, 1)`;
    els.handle.style.transform = 'translate3d(0, 0, 0)';
    els.handle.setAttribute('aria-valuenow', '0');
  }
  const fade = `opacity ${reducedMotion ? '0s' : '0.2s'} ease`;
  [els.left, els.right, els.single].forEach((el) => {
    if (el) {
      el.style.transition = fade;
      el.style.opacity = '1';
    }
  });
}
