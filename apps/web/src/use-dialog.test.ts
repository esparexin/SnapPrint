import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  focusInitialDialogTarget,
  handleDialogTabTrap,
  restorePreviousFocus,
} from '../src/dialog-focus.js';
import {
  lockScroll,
  unlockScroll,
  getOpenDialogCount,
  getActiveDialogStack,
  pushDialogToStack,
  popDialogFromStack,
  resetDialogStateForTests,
} from '../app/hooks/use-dialog.js';

describe('useDialog Scroll Locking & Restoration Logic', () => {
  let mockScrollTo: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetDialogStateForTests();

    mockScrollTo = vi.fn();

    const mockBody = {
      style: {
        overflow: '',
      },
    };

    const mockHtml = {
      style: {
        overscrollBehavior: '',
      },
      scrollTop: 0,
    };

    vi.stubGlobal('document', {
      body: mockBody,
      documentElement: mockHtml,
    });

    vi.stubGlobal('window', {
      scrollY: 240,
      scrollTo: mockScrollTo,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('locks body overflow and document overscroll on first dialog open', () => {
    expect(getOpenDialogCount()).toBe(0);
    lockScroll();

    expect(getOpenDialogCount()).toBe(1);
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overscrollBehavior).toBe('contain');
  });

  it('supports nested dialogs without premature unlock', () => {
    lockScroll(); // Dialog 1 (e.g. Printer Fleet)
    lockScroll(); // Dialog 2 (e.g. Pair Agent child modal)

    expect(getOpenDialogCount()).toBe(2);
    expect(document.body.style.overflow).toBe('hidden');

    unlockScroll(); // Close Dialog 2
    expect(getOpenDialogCount()).toBe(1);
    expect(document.body.style.overflow).toBe('hidden');
    expect(mockScrollTo).not.toHaveBeenCalled();

    unlockScroll(); // Close Dialog 1
    expect(getOpenDialogCount()).toBe(0);
    expect(document.body.style.overflow).toBe('');
    expect(document.documentElement.style.overscrollBehavior).toBe('');
    expect(mockScrollTo).toHaveBeenCalledWith({
      top: 240,
      left: 0,
      behavior: 'instant',
    });
  });

  it('restores original scroll position after closing', () => {
    (window as unknown as { scrollY: number }).scrollY = 580;
    lockScroll();

    expect(document.body.style.overflow).toBe('hidden');

    unlockScroll();
    expect(mockScrollTo).toHaveBeenCalledWith({
      top: 580,
      left: 0,
      behavior: 'instant',
    });
  });

  it('manages LIFO active dialog stack correctly for nested dialogs', () => {
    expect(getActiveDialogStack()).toEqual([]);

    pushDialogToStack('dialog-parent');
    expect(getActiveDialogStack()).toEqual(['dialog-parent']);

    pushDialogToStack('dialog-child');
    expect(getActiveDialogStack()).toEqual(['dialog-parent', 'dialog-child']);

    // Pop child first
    popDialogFromStack('dialog-child');
    expect(getActiveDialogStack()).toEqual(['dialog-parent']);

    // Pop parent
    popDialogFromStack('dialog-parent');
    expect(getActiveDialogStack()).toEqual([]);
  });

  it('safely handles non-existent dialog ID pop', () => {
    pushDialogToStack('dialog-1');
    popDialogFromStack('non-existent');
    expect(getActiveDialogStack()).toEqual(['dialog-1']);
  });

  it('traps Tab focus within dialog focusables, focuses initial target, and restores focus', () => {
    const firstBtn = {
      focus: vi.fn(),
      hasAttribute: () => false,
      getAttribute: () => null,
    } as unknown as HTMLElement;
    const lastBtn = {
      focus: vi.fn(),
      hasAttribute: () => false,
      getAttribute: () => null,
    } as unknown as HTMLElement;
    const container = {
      focus: vi.fn(),
      contains: () => false,
      querySelector: () => null,
      querySelectorAll: () => [firstBtn, lastBtn],
    } as unknown as HTMLElement;

    (document as unknown as { activeElement: unknown }).activeElement = null;
    focusInitialDialogTarget(container);
    expect(firstBtn.focus).toHaveBeenCalledTimes(1);

    (container as unknown as { contains: () => boolean }).contains = () => true;
    (document as unknown as { activeElement: unknown }).activeElement = lastBtn;
    const tabEvent = {
      key: 'Tab',
      shiftKey: false,
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    expect(handleDialogTabTrap(tabEvent, container)).toBe(true);
    expect(tabEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(firstBtn.focus).toHaveBeenCalledTimes(2);

    (document as unknown as { activeElement: unknown }).activeElement = firstBtn;
    const shiftTabEvent = {
      key: 'Tab',
      shiftKey: true,
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    expect(handleDialogTabTrap(shiftTabEvent, container)).toBe(true);
    expect(shiftTabEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(lastBtn.focus).toHaveBeenCalledTimes(1);

    const opener = { focus: vi.fn(), isConnected: true } as unknown as HTMLElement;
    restorePreviousFocus(opener);
    expect(opener.focus).toHaveBeenCalledTimes(1);
  });
});
