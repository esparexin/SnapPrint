let openDialogCount = 0;
let preservedScrollY = 0;
let previousBodyOverflow = '';
let previousHtmlOverscroll = '';
let activeDialogStack: string[] = [];

export const getOpenDialogCount = (): number => openDialogCount;
export const getActiveDialogStack = (): string[] => [...activeDialogStack];
export const isTopDialog = (id: string): boolean =>
  activeDialogStack[activeDialogStack.length - 1] === id;
export const pushDialogToStack = (id: string): void => {
  activeDialogStack.push(id);
};
export const popDialogFromStack = (id: string): void => {
  const idx = activeDialogStack.lastIndexOf(id);
  if (idx !== -1) activeDialogStack.splice(idx, 1);
};

export function resetDialogStateForTests(): void {
  openDialogCount = 0;
  preservedScrollY = 0;
  previousBodyOverflow = '';
  previousHtmlOverscroll = '';
  activeDialogStack = [];
}

export function lockScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (openDialogCount === 0) {
    preservedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    previousBodyOverflow = document.body.style.overflow;
    previousHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'contain';
  }
  openDialogCount += 1;
}

export function unlockScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  openDialogCount = Math.max(0, openDialogCount - 1);
  if (openDialogCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    document.documentElement.style.overscrollBehavior = previousHtmlOverscroll;
    window.scrollTo({ top: preservedScrollY, left: 0, behavior: 'instant' as ScrollBehavior });
  }
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );
}

export function focusInitialDialogTarget(container: HTMLElement | null): void {
  if (!container || typeof document === 'undefined') return;
  const active = document.activeElement as HTMLElement | null;
  if (active && typeof container.contains === 'function' && container.contains(active)) return;
  const autoFocusTarget =
    typeof container.querySelector === 'function'
      ? container.querySelector<HTMLElement>('[autofocus]')
      : null;
  const target = autoFocusTarget ?? getFocusableElements(container)[0] ?? container;
  if (typeof target.focus === 'function') {
    try {
      target.focus({ preventScroll: true });
    } catch {
      target.focus();
    }
  }
}

export function handleDialogTabTrap(event: KeyboardEvent, container: HTMLElement | null): boolean {
  if (event.key !== 'Tab' || !container || typeof document === 'undefined') return false;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    event.preventDefault();
    container.focus?.();
    return true;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement as HTMLElement | null;
  const inside = Boolean(
    active && typeof container.contains === 'function' && container.contains(active)
  );
  if (event.shiftKey) {
    if (!inside || active === first || active === container) {
      event.preventDefault();
      last.focus?.();
      return true;
    }
  } else if (!inside || active === last) {
    event.preventDefault();
    first.focus?.();
    return true;
  }
  return false;
}

export function restorePreviousFocus(el: HTMLElement | null): void {
  if (!el || typeof el.focus !== 'function') return;
  if ('isConnected' in el && !el.isConnected) return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}
