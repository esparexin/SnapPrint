import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { resolvePreviewScrollBehavior } from './print-preview-labels';
import {
  computeMinimalRevealScrollDelta,
  detectSoftwareKeyboardOpen,
  isTextEntryElement,
  revealElementInVisualViewport,
  resolveVisibleStickyBounds,
} from './viewport-keyboard';

describe('viewport-keyboard utilities', () => {
  it('identifies only non-readonly text-entry inputs and excludes buttons/files', () => {
    const makeEl = (tag: string, attrs: Record<string, string | boolean> = {}) =>
      ({
        tagName: tag,
        type: typeof attrs.type === 'string' ? attrs.type : 'text',
        readOnly: Boolean(attrs.readOnly),
        disabled: Boolean(attrs.disabled),
        isContentEditable: Boolean(attrs.isContentEditable),
        getAttribute: (name: string) => {
          const val = attrs[name];
          return typeof val === 'string' ? val : null;
        },
      }) as unknown as Element;

    expect(isTextEntryElement(makeEl('INPUT', { type: 'text' }))).toBe(true);
    expect(isTextEntryElement(makeEl('INPUT', { type: 'tel' }))).toBe(true);
    expect(isTextEntryElement(makeEl('TEXTAREA'))).toBe(true);
    expect(isTextEntryElement(makeEl('DIV', { isContentEditable: true }))).toBe(true);
    expect(isTextEntryElement(makeEl('INPUT', { type: 'file' }))).toBe(false);
    expect(isTextEntryElement(makeEl('INPUT', { type: 'text', readOnly: true }))).toBe(false);
    expect(isTextEntryElement(makeEl('BUTTON'))).toBe(false);
    expect(isTextEntryElement(null)).toBe(false);
  });

  it('detects software keyboards across visual-resize and content-resize while ignoring hardware keyboards, toolbars, and pinch zoom', () => {
    // Hardware keyboard / desktop: focus without visual viewport shrink -> false
    expect(
      detectSoftwareKeyboardOpen({
        isEditableFocused: true,
        layoutHeight: 844,
        visualHeight: 844,
        visualScale: 1,
        baselineHeight: 844,
        isCoarsePointer: false,
      })
    ).toBe(false);

    // iOS Safari / Brave software keyboard: layoutHeight stays 844, visualHeight drops to 460 -> true
    expect(
      detectSoftwareKeyboardOpen({
        isEditableFocused: true,
        layoutHeight: 844,
        visualHeight: 460,
        visualScale: 1,
        baselineHeight: 844,
        isCoarsePointer: true,
      })
    ).toBe(true);

    // Android resizes-content keyboard: both layout & visual shrink significantly below pre-focus baseline -> true
    expect(
      detectSoftwareKeyboardOpen({
        isEditableFocused: true,
        layoutHeight: 470,
        visualHeight: 470,
        visualScale: 1,
        baselineHeight: 844,
        isCoarsePointer: true,
      })
    ).toBe(true);

    // Mobile browser URL toolbar resize (~8% height delta) -> false
    expect(
      detectSoftwareKeyboardOpen({
        isEditableFocused: true,
        layoutHeight: 780,
        visualHeight: 780,
        visualScale: 1,
        baselineHeight: 844,
        isCoarsePointer: true,
      })
    ).toBe(false);

    // Pinch zoom (scale 2x): unscaled visual viewport matches layoutHeight -> false
    expect(
      detectSoftwareKeyboardOpen({
        isEditableFocused: true,
        layoutHeight: 844,
        visualHeight: 422,
        visualScale: 2,
        baselineHeight: 844,
        isCoarsePointer: true,
      })
    ).toBe(false);

    // Unfocused even with shrunk viewport -> false
    expect(
      detectSoftwareKeyboardOpen({
        isEditableFocused: false,
        layoutHeight: 844,
        visualHeight: 460,
        visualScale: 1,
        baselineHeight: 844,
        isCoarsePointer: true,
      })
    ).toBe(false);
  });

  it('computes zero scroll when input is already visible and minimal scroll delta when obscured', () => {
    // Already visible inside [0, 460] with 12px margin -> 0px
    expect(
      computeMinimalRevealScrollDelta({
        rectTop: 280,
        rectBottom: 324,
        viewportTop: 0,
        viewportBottom: 460,
      })
    ).toBe(0);

    // Obscured at bottom by keyboard -> scrolls only minimum necessary to reveal bottom + margin
    expect(
      computeMinimalRevealScrollDelta({
        rectTop: 450,
        rectBottom: 494,
        viewportTop: 0,
        viewportBottom: 460,
      })
    ).toBe(46);

    // Obscured above viewport -> scrolls up minimum necessary to reveal top + margin
    expect(
      computeMinimalRevealScrollDelta({
        rectTop: -20,
        rectBottom: 24,
        viewportTop: 0,
        viewportBottom: 460,
      })
    ).toBe(-32);
  });

  it('computes safe visual bounds from actual visible top/bottom sticky overlays', () => {
    const bounds = resolveVisibleStickyBounds({
      viewportTop: 0,
      viewportBottom: 500,
      topOverlayRect: { top: 0, bottom: 56, height: 56, width: 375 } as DOMRect,
      bottomOverlayRect: { top: 430, bottom: 500, height: 70, width: 375 } as DOMRect,
    });
    expect(bounds).toEqual({ effectiveTop: 56, effectiveBottom: 430 });

    const noOverlay = resolveVisibleStickyBounds({
      viewportTop: 0,
      viewportBottom: 500,
      topOverlayRect: null,
      bottomOverlayRect: null,
    });
    expect(noOverlay).toEqual({ effectiveTop: 0, effectiveBottom: 500 });
  });

  it('uses instant scroll for keyboard reveal and storefront stage transitions without breaking global smooth scroll', () => {
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    const scrollByMock = vi.fn();
    Object.defineProperty(globalThis, 'window', {
      value: {
        innerHeight: 460,
        visualViewport: { offsetTop: 0, height: 460 },
        scrollBy: scrollByMock,
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: { querySelector: () => null },
      configurable: true,
      writable: true,
    });
    try {
      const fakeEl = {
        parentElement: null,
        getBoundingClientRect: () => ({ top: 450, bottom: 494, left: 0, right: 300 }),
      } as unknown as HTMLElement;
      expect(revealElementInVisualViewport(fakeEl)).toBe(true);
      expect(scrollByMock).toHaveBeenCalledWith({ top: 46, left: 0, behavior: 'instant' });
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      });
    }

    const css = fs.readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf-8');
    const hookSrc = fs.readFileSync(
      path.resolve(__dirname, '../app/hooks/use-mobile-keyboard.ts'),
      'utf-8'
    );
    const workflowSrc = fs.readFileSync(
      path.resolve(__dirname, '../app/s/[slug]/document-print-workflow.tsx'),
      'utf-8'
    );
    expect(css).toMatch(/html:has\(\.sf-main\)\s*\{[^}]*scroll-behavior:\s*auto;/);
    expect(hookSrc).toContain('handleViewportScroll = () => syncKeyboardState(false)');
    expect(hookSrc).toContain('settleTimerId');
    expect(workflowSrc).toContain("behavior: 'instant'");
    expect(resolvePreviewScrollBehavior()).toBe('smooth');
    Object.defineProperty(globalThis, 'window', {
      value: { matchMedia: () => ({ matches: true }) },
      configurable: true,
      writable: true,
    });
    try {
      expect(resolvePreviewScrollBehavior()).toBe('instant');
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });
});
