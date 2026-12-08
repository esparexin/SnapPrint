import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomPaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import { StudioPrinter } from './printer-client.js';

const hookRuntime = {
  slots: [] as unknown[],
  refs: new Map<number, { current: unknown }>(),
  cursor: 0,
  pendingEffects: [] as Array<{ idx: number; run: () => void | (() => void) }>,
  cleanups: new Map<number, () => void>(),
};

function resetHooks() {
  for (const cleanup of hookRuntime.cleanups.values()) cleanup();
  hookRuntime.slots = [];
  hookRuntime.refs.clear();
  hookRuntime.cursor = 0;
  hookRuntime.pendingEffects = [];
  hookRuntime.cleanups.clear();
}

function flushEffects() {
  for (const eff of hookRuntime.pendingEffects.splice(0)) {
    hookRuntime.cleanups.get(eff.idx)?.();
    const cleanup = eff.run();
    if (typeof cleanup === 'function') hookRuntime.cleanups.set(eff.idx, cleanup);
  }
}

function depsChanged(prev?: unknown[], next?: unknown[]) {
  return (
    !prev || !next || prev.length !== next.length || next.some((v, i) => !Object.is(v, prev[i]))
  );
}

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    default: actual,
    useState: (init: unknown) => {
      const idx = hookRuntime.cursor++;
      if (!(idx in hookRuntime.slots)) {
        hookRuntime.slots[idx] = typeof init === 'function' ? (init as () => unknown)() : init;
      }
      return [
        hookRuntime.slots[idx],
        (u: unknown) => {
          const prev = hookRuntime.slots[idx];
          hookRuntime.slots[idx] =
            typeof u === 'function' ? (u as (p: unknown) => unknown)(prev) : u;
        },
      ];
    },
    useMemo: (fn: () => unknown, deps?: unknown[]) => {
      const idx = hookRuntime.cursor++;
      const prev = hookRuntime.slots[idx] as { deps?: unknown[]; val: unknown } | undefined;
      if (!prev || depsChanged(prev.deps, deps)) {
        hookRuntime.slots[idx] = { deps, val: fn() };
      }
      return (hookRuntime.slots[idx] as { val: unknown }).val;
    },
    useCallback: (fn: unknown) => fn,
    useRef: (init: unknown) => {
      const idx = hookRuntime.cursor++;
      if (!hookRuntime.refs.has(idx)) hookRuntime.refs.set(idx, { current: init });
      return hookRuntime.refs.get(idx)!;
    },
    useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
      const idx = hookRuntime.cursor++;
      if (deps === undefined || depsChanged(hookRuntime.slots[idx] as unknown[], deps)) {
        hookRuntime.slots[idx] = deps;
        hookRuntime.pendingEffects.push({ idx, run: effect });
      }
    },
  };
});

import { usePrinterConfigForm } from '../app/hooks/use-printer-config-form.js';
import { usePrinterExpandState } from '../app/hooks/use-printer-expand-state.js';

const basePrinter: StudioPrinter = {
  id: 'prn_1',
  studioId: 'std_1',
  name: 'Epson L805',
  driverName: 'Epson L805',
  role: 'primary',
  printMode: 'both',
  isColorSupported: true,
  supportedPaperSizes: ['A4', 'A3'],
  duplexSupport: 'unsupported',
  status: 'online',
  lastSeenAt: '2026-12-01T10:00:00.000Z',
};

describe('Printer Unsaved Guard, Discard, Revert & Save Failure (#209)', () => {
  beforeEach(() => resetHooks());
  afterEach(() => vi.unstubAllGlobals());

  function renderCombined(
    printer: StudioPrinter = basePrinter,
    onConfigSaved: () => void | Promise<void> = vi.fn(),
    customSizes: CustomPaperSize[] = []
  ) {
    hookRuntime.cursor = 0;
    const expand = usePrinterExpandState();
    const form =
      expand.expandedPrinterId === printer.id
        ? usePrinterConfigForm({
            studioId: 'std_1',
            printer,
            customSizes,
            draftPrintMode: expand.draftPrintMode,
            onConfigSaved,
            onDirtyChange: expand.setHasUnsavedChanges,
            onCloseAfterSave: expand.closeAfterSave,
            saveTriggerRef: expand.saveTriggerRef,
          })
        : null;
    flushEffects();
    return { expand, form };
  }

  it('stages printMode without API call, blocks navigation, and discards cleanly', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const navFn = vi.fn();

    let state = renderCombined();
    state.expand.requestChangePrintMode('prn_1', 'bw_only');
    state = renderCombined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(state.expand.expandedPrinterId).toBe('prn_1');
    expect(state.expand.draftPrintMode).toBe('bw_only');
    expect(state.form?.hasUnsavedChanges).toBe(true);

    // Trigger Dirty sync & guard navigation
    state = renderCombined();
    expect(state.expand.hasUnsavedChanges).toBe(true);
    state.expand.guardNavigation(navFn);
    state = renderCombined();
    expect(navFn).not.toHaveBeenCalled();
    expect(state.expand.pendingAction?.type).toBe('navigate');

    // Cancel keeps changes intact
    state.expand.handleCancelSwitch();
    state = renderCombined();
    expect(state.expand.pendingAction).toBeNull();
    expect(state.expand.draftPrintMode).toBe('bw_only');

    // Discard clears draftPrintMode & runs navigation
    state.expand.guardNavigation(navFn);
    state = renderCombined();
    state.expand.handleDiscardAndProceed();
    state = renderCombined();
    expect(navFn).toHaveBeenCalledTimes(1);
    expect(state.expand.expandedPrinterId).toBeNull();
    expect(state.expand.draftPrintMode).toBeNull();
    expect(state.expand.hasUnsavedChanges).toBe(false);
  });

  it('preserves unsaved edits across size switching and handles revert-to-original', () => {
    let state = renderCombined();
    state.expand.requestSelectPrinter('prn_1');
    state = renderCombined();

    const updatedRates: StudioPrintRatesContract = {
      ...state.form!.rates,
      A4: {
        ...state.form!.rates.A4,
        black_and_white: { singleSidedMinor: 500, doubleSidedMinor: 1000 },
      },
    };
    state.form!.setRates(updatedRates);
    state = renderCombined();
    expect(state.form!.hasUnsavedChanges).toBe(true);

    // Switch sizes by editing A3 while keeping A4 rate in draft
    state.form!.setRates({
      ...state.form!.rates,
      A3: {
        ...state.form!.rates.A3,
        black_and_white: { singleSidedMinor: 700, doubleSidedMinor: 1400 },
      },
    });
    state = renderCombined();
    expect(state.form!.rates.A4?.black_and_white?.singleSidedMinor).toBe(500);
    expect(state.form!.rates.A3?.black_and_white?.singleSidedMinor).toBe(700);

    // Revert back to original values
    state.form!.setRates({
      ...state.form!.rates,
      A4: {
        ...state.form!.rates.A4,
        black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 400 },
      },
      A3: {
        ...state.form!.rates.A3,
        black_and_white: { singleSidedMinor: 500, doubleSidedMinor: 1000 },
      },
    });
    state = renderCombined();
    expect(state.form!.hasUnsavedChanges).toBe(false);
  });

  it('retains pending changes on save failure and completes cleanly on retry/readback', async () => {
    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
    let fail = true;
    let serverPrinter: StudioPrinter = { ...basePrinter };
    const fetchMock = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
      if (fail) return new Response(JSON.stringify({ message: 'Server error' }), { status: 500 });
      const body = JSON.parse(String(init?.body)) as Partial<StudioPrinter>;
      serverPrinter = { ...serverPrinter, ...body };
      return new Response(JSON.stringify({ success: true, printer: serverPrinter }), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onConfigSaved = vi.fn();

    let state = renderCombined(serverPrinter, onConfigSaved);
    state.expand.requestChangePrintMode('prn_1', 'color_only');
    state = renderCombined(serverPrinter, onConfigSaved);
    state.form!.handleToggleSize('A3');
    state = renderCombined(serverPrinter, onConfigSaved);

    // Failed save via modal Save & Switch must NOT clear pending changes
    state.expand.requestSelectPrinter('prn_1');
    state = renderCombined(serverPrinter, onConfigSaved);
    await state.expand.handleSaveAndProceed();
    state = renderCombined(serverPrinter, onConfigSaved);
    expect(state.expand.switchError).toContain('Could not save changes');
    expect(state.expand.pendingAction?.type).toBe('collapse');
    expect(state.expand.draftPrintMode).toBe('color_only');
    expect(state.form!.sizes).toEqual(['A4']);

    // Retry succeeds and updates readback
    fail = false;
    await state.expand.handleSaveAndProceed();
    state = renderCombined(serverPrinter, onConfigSaved);
    expect(onConfigSaved).toHaveBeenCalledTimes(1);
    expect(serverPrinter.printMode).toBe('color_only');
    expect(serverPrinter.supportedPaperSizes).toEqual(['A4']);
    expect(state.expand.expandedPrinterId).toBeNull();
    expect(state.expand.hasUnsavedChanges).toBe(false);
  });
});
