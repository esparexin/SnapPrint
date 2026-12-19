import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

const hookState = {
  slots: [] as unknown[],
  refs: new Map<number, { current: unknown }>(),
  cursor: 0,
  pendingEffects: [] as Array<{ idx: number; run: () => void | (() => void) }>,
  cleanups: new Map<number, () => void>(),
};

function resetHooks() {
  for (const cleanup of hookState.cleanups.values()) cleanup();
  hookState.slots = [];
  hookState.refs.clear();
  hookState.cursor = 0;
  hookState.pendingEffects = [];
  hookState.cleanups.clear();
}

function flushEffects() {
  for (const eff of hookState.pendingEffects.splice(0)) {
    hookState.cleanups.get(eff.idx)?.();
    const cleanup = eff.run();
    if (typeof cleanup === 'function') hookState.cleanups.set(eff.idx, cleanup);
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
      const idx = hookState.cursor++;
      if (!(idx in hookState.slots)) {
        hookState.slots[idx] = typeof init === 'function' ? (init as () => unknown)() : init;
      }
      return [
        hookState.slots[idx],
        (u: unknown) => {
          const prev = hookState.slots[idx];
          hookState.slots[idx] = typeof u === 'function' ? (u as (p: unknown) => unknown)(prev) : u;
        },
      ];
    },
    useMemo: (fn: () => unknown, deps?: unknown[]) => {
      const idx = hookState.cursor++;
      const prev = hookState.slots[idx] as { deps?: unknown[]; val: unknown } | undefined;
      if (!prev || depsChanged(prev.deps, deps)) hookState.slots[idx] = { deps, val: fn() };
      return (hookState.slots[idx] as { val: unknown }).val;
    },
    useCallback: (fn: unknown) => fn,
    useRef: (init: unknown) => {
      const idx = hookState.cursor++;
      if (!hookState.refs.has(idx)) hookState.refs.set(idx, { current: init });
      return hookState.refs.get(idx)!;
    },
    useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
      const idx = hookState.cursor++;
      if (deps === undefined || depsChanged(hookState.slots[idx] as unknown[], deps)) {
        hookState.slots[idx] = deps;
        hookState.pendingEffects.push({ idx, run: effect });
      }
    },
  };
});

vi.mock('../app/components/modal-sheet-shell.js', () => ({
  ModalSheetShell: ({
    isOpen,
    children,
    footer,
    title,
  }: {
    isOpen: boolean;
    children: React.ReactNode;
    footer?: React.ReactNode;
    title: string;
  }) =>
    isOpen
      ? React.createElement(
          'div',
          { 'data-testid': 'modal', 'aria-label': title },
          children,
          footer
        )
      : null,
}));

import { UnsavedChangesModal } from '../app/components/unsaved-changes-modal.js';
import { useUnsavedChangesGuard } from '../app/hooks/use-unsaved-changes-guard.js';

describe('Centralized Unsaved Changes Guard & BeforeUnload (#224)', () => {
  beforeEach(() => resetHooks());
  afterEach(() => vi.unstubAllGlobals());

  function renderGuard(opts: {
    isDirty: boolean;
    saveTrigger?: () => Promise<boolean>;
    onDiscard?: () => void;
  }) {
    hookState.cursor = 0;
    const guard = useUnsavedChangesGuard(opts);
    flushEffects();
    return guard;
  }

  it('registers and cleans up beforeunload listener strictly based on dirty state', () => {
    const addListener = vi.fn();
    const removeListener = vi.fn();
    vi.stubGlobal('window', { addEventListener: addListener, removeEventListener: removeListener });

    renderGuard({ isDirty: false });
    expect(addListener).not.toHaveBeenCalled();

    renderGuard({ isDirty: true });
    expect(addListener).toHaveBeenCalledWith('beforeunload', expect.any(Function));
    const registered = addListener.mock.calls[0][1] as (e: {
      preventDefault: () => void;
      returnValue?: string;
    }) => void;
    const fakeEvt = { preventDefault: vi.fn(), returnValue: undefined as string | undefined };
    registered(fakeEvt);
    expect(fakeEvt.preventDefault).toHaveBeenCalledTimes(1);
    expect(fakeEvt.returnValue).toBe('');

    renderGuard({ isDirty: false });
    expect(removeListener).toHaveBeenCalledWith('beforeunload', registered);
  });

  it('handles Save, Discard, Continue Editing, failed save, and duplicate submit prevention', async () => {
    const navFn = vi.fn();
    const onDiscard = vi.fn();
    let resolveSave!: (ok: boolean) => void;
    const saveTrigger = vi.fn(
      () =>
        new Promise<boolean>((r) => {
          resolveSave = r;
        })
    );

    let guard = renderGuard({ isDirty: false, saveTrigger, onDiscard });
    guard.guardNavigation(navFn);
    expect(navFn).toHaveBeenCalledTimes(1);

    guard = renderGuard({ isDirty: true, saveTrigger, onDiscard });
    guard.guardNavigation(navFn);
    guard = renderGuard({ isDirty: true, saveTrigger, onDiscard });
    expect(navFn).toHaveBeenCalledTimes(1);
    expect(guard.pendingAction).not.toBeNull();

    // Continue Editing leaves form intact without navigating or saving
    guard.handleContinueEditing();
    guard = renderGuard({ isDirty: true, saveTrigger, onDiscard });
    expect(guard.pendingAction).toBeNull();
    expect(saveTrigger).not.toHaveBeenCalled();

    // Save Changes blocks duplicate concurrent submissions and preserves draft on failure
    guard.guardNavigation(navFn);
    guard = renderGuard({ isDirty: true, saveTrigger, onDiscard });
    const p1 = guard.handleSaveAndProceed();
    const p2 = guard.handleSaveAndProceed();
    expect(saveTrigger).toHaveBeenCalledTimes(1);
    resolveSave(false);
    await Promise.all([p1, p2]);
    guard = renderGuard({ isDirty: true, saveTrigger, onDiscard });
    expect(guard.error).toContain('Could not save changes');
    expect(guard.pendingAction).not.toBeNull();
    expect(navFn).toHaveBeenCalledTimes(1);

    // Retry Save succeeds and runs pending navigation
    const p3 = guard.handleSaveAndProceed();
    resolveSave(true);
    await p3;
    guard = renderGuard({ isDirty: false, saveTrigger, onDiscard });
    expect(guard.pendingAction).toBeNull();
    expect(navFn).toHaveBeenCalledTimes(2);

    // Discard calls onDiscard and proceeds
    guard = renderGuard({ isDirty: true, saveTrigger, onDiscard });
    guard.guardNavigation(navFn);
    guard = renderGuard({ isDirty: true, saveTrigger, onDiscard });
    guard.handleDiscardAndProceed();
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(navFn).toHaveBeenCalledTimes(3);
  });

  it('renders Save Changes, Discard Changes, Continue Editing, and error alert in UnsavedChangesModal', () => {
    const html = renderToStaticMarkup(
      React.createElement(UnsavedChangesModal, {
        isOpen: true,
        saving: false,
        error: 'Validation failed',
        onSaveAndProceed: vi.fn(),
        onDiscardAndProceed: vi.fn(),
        onContinueEditing: vi.fn(),
      })
    );
    expect(html).toContain('Save Changes');
    expect(html).toContain('Discard Changes');
    expect(html).toContain('Continue Editing');
    expect(html).toContain('Validation failed');
    expect(html).not.toContain('>Cancel<');
  });
});
