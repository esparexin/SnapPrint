import { SmartPaperCrop } from '@snapprint/contracts';
import type { PointerPoint } from './smart-paper-gesture-helpers';

export type CropHandle = 'nw' | 'ne' | 'sw' | 'se';

export const ARROW_DELTAS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export const computePointerDistance = (a: PointerPoint, b: PointerPoint): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

export function clampVisualCrop(crop: SmartPaperCrop): SmartPaperCrop {
  const minSpan = 0.1;
  const xRatio = Math.max(0, Math.min(1 - minSpan, Number(crop.xRatio.toFixed(4))));
  const yRatio = Math.max(0, Math.min(1 - minSpan, Number(crop.yRatio.toFixed(4))));
  const widthRatio = Math.max(minSpan, Math.min(1 - xRatio, Number(crop.widthRatio.toFixed(4))));
  const heightRatio = Math.max(minSpan, Math.min(1 - yRatio, Number(crop.heightRatio.toFixed(4))));
  return { xRatio, yRatio, widthRatio, heightRatio };
}

export function resizeCropByCornerHandle(
  crop: SmartPaperCrop,
  handle: CropHandle,
  dx: number,
  dy: number
): SmartPaperCrop {
  const min = 0.1;
  let left = crop.xRatio;
  let top = crop.yRatio;
  let right = crop.xRatio + crop.widthRatio;
  let bottom = crop.yRatio + crop.heightRatio;
  if (handle.includes('w')) left = Math.max(0, Math.min(right - min, left + dx));
  if (handle.includes('e')) right = Math.min(1, Math.max(left + min, right + dx));
  if (handle.includes('n')) top = Math.max(0, Math.min(bottom - min, top + dy));
  if (handle.includes('s')) bottom = Math.min(1, Math.max(top + min, bottom + dy));
  return clampVisualCrop({
    xRatio: left,
    yRatio: top,
    widthRatio: right - left,
    heightRatio: bottom - top,
  });
}

export function computeCardFramerKeyDelta(key: string, panX: number, panY: number, zoom: number) {
  const arrow = ARROW_DELTAS[key];
  if (arrow) return { panX: panX + arrow[0] * 0.15, panY: panY + arrow[1] * 0.15, zoom };
  if (key === '+' || key === '=') return { panX, panY, zoom: zoom + 0.2 };
  if (key === '-' || key === '_') return { panX, panY, zoom: zoom - 0.2 };
  return null;
}

export function clampCardTransform(panX: number, panY: number, zoom: number) {
  return {
    panX: Math.max(-1, Math.min(1, panX)),
    panY: Math.max(-1, Math.min(1, panY)),
    zoom: Math.max(1, Math.min(4, zoom)),
  };
}

export interface CardGestureState {
  pinch: { dist: number; startZoom: number } | null;
  drag: { x: number; y: number; startPanX: number; startPanY: number } | null;
}

export function handleCardPointer(
  phase: 'down' | 'move' | 'up',
  pointers: Map<number, PointerPoint>,
  gesture: CardGestureState,
  pointerId: number,
  x: number,
  y: number,
  tf: { panX: number; panY: number; zoom: number }
) {
  if (phase === 'up') {
    pointers.delete(pointerId);
    if (pointers.size < 2) gesture.pinch = null;
    if (pointers.size === 0) gesture.drag = null;
    return null;
  }
  pointers.set(pointerId, { x, y });
  const pts = Array.from(pointers.values());
  if (phase === 'down') {
    if (pts.length === 2 && pts[0] && pts[1]) {
      gesture.pinch = { dist: computePointerDistance(pts[0], pts[1]), startZoom: tf.zoom };
      gesture.drag = null;
    } else {
      gesture.pinch = null;
      gesture.drag = { x, y, startPanX: tf.panX, startPanY: tf.panY };
    }
    return null;
  }
  if (pts.length === 2 && gesture.pinch && pts[0] && pts[1]) {
    const scale = computePointerDistance(pts[0], pts[1]) / Math.max(1, gesture.pinch.dist);
    return clampCardTransform(tf.panX, tf.panY, gesture.pinch.startZoom * scale);
  }
  if (!gesture.drag) return null;
  return clampCardTransform(
    gesture.drag.startPanX + (gesture.drag.x - x) / 100,
    gesture.drag.startPanY + (gesture.drag.y - y) / 100,
    tf.zoom
  );
}

export function getCropSelectionStyle(crop: SmartPaperCrop) {
  return {
    position: 'absolute' as const,
    left: `${crop.xRatio * 100}%`,
    top: `${crop.yRatio * 100}%`,
    width: `${crop.widthRatio * 100}%`,
    height: `${crop.heightRatio * 100}%`,
    border: '2px solid #38bdf8',
    boxShadow: 'inset 0 0 0 1px rgba(15, 23, 42, 0.25)',
  };
}

export function isFullCropBox(crop: SmartPaperCrop): boolean {
  return (
    crop.xRatio < 0.01 && crop.yRatio < 0.01 && crop.widthRatio > 0.99 && crop.heightRatio > 0.99
  );
}

export function bindCardWheelZoom(
  el: HTMLElement | null,
  onDelta: (deltaZoom: number) => void
): (() => void) | undefined {
  if (!el) return undefined;
  const handleWheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    onDelta(e.deltaY < 0 ? 0.15 : -0.15);
  };
  el.addEventListener('wheel', handleWheel, { passive: false });
  return () => el.removeEventListener('wheel', handleWheel);
}

export interface CropDragState {
  handle: CropHandle;
  x: number;
  y: number;
  start: SmartPaperCrop;
  pointerId: number;
  rect: { width: number; height: number };
}

export function createCropDragState(
  handle: CropHandle,
  crop: SmartPaperCrop,
  boxEl: HTMLElement | null,
  e: { clientX: number; clientY: number; pointerId: number }
): CropDragState | null {
  if (!boxEl) return null;
  const r = boxEl.getBoundingClientRect();
  return {
    handle,
    x: e.clientX,
    y: e.clientY,
    start: crop,
    pointerId: e.pointerId,
    rect: { width: Math.max(1, r.width), height: Math.max(1, r.height) },
  };
}

export function computeCropDragStep(
  d: CropDragState,
  clientX: number,
  clientY: number
): SmartPaperCrop {
  return resizeCropByCornerHandle(
    d.start,
    d.handle,
    (clientX - d.x) / d.rect.width,
    (clientY - d.y) / d.rect.height
  );
}

export function measureAdjustDialogPaperMaxHeight(dialog: HTMLElement | null): number | null {
  if (!dialog) return null;
  const body = dialog.querySelector('.sf-adjust-body') as HTMLElement | null;
  const canvas = dialog.querySelector('.sf-paper-canvas') as HTMLElement | null;
  if (!body || !canvas) return null;
  const maxDialogH =
    parseFloat(getComputedStyle(dialog).maxHeight) ||
    Math.floor((window.visualViewport?.height ?? window.innerHeight) * 0.94);
  const chromeH =
    dialog.offsetHeight - body.offsetHeight + (body.scrollHeight - canvas.clientHeight);
  return Math.max(150, Math.floor(maxDialogH - chromeH - 6));
}

export function observeAdjustDialogBudget(el: HTMLElement | null): (() => void) | undefined {
  if (!el || typeof window === 'undefined') return undefined;
  const sync = () => {
    const maxH = measureAdjustDialogPaperMaxHeight(el);
    if (maxH) el.style.setProperty('--sf-paper-max-h', `${maxH}px`);
  };
  const rafId = requestAnimationFrame(sync);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
  ro?.observe(el);
  window.addEventListener('resize', sync);
  window.visualViewport?.addEventListener('resize', sync);
  return () => {
    cancelAnimationFrame(rafId);
    ro?.disconnect();
    window.removeEventListener('resize', sync);
    window.visualViewport?.removeEventListener('resize', sync);
  };
}

export function observeElementBox(
  el: HTMLElement | null,
  onSize: (size: { width: number; height: number }) => void
): (() => void) | undefined {
  if (!el || typeof ResizeObserver === 'undefined') return undefined;
  const sync = () => {
    const r = el.getBoundingClientRect();
    onSize({ width: r.width, height: r.height });
  };
  sync();
  const ro = new ResizeObserver(sync);
  ro.observe(el);
  return () => ro.disconnect();
}
