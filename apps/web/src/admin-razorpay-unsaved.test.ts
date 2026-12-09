import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPrinterConfigItem, Studio } from '@snapprint/contracts';

const hookState = {
  slots: [] as unknown[],
  refs: new Map<number, { current: unknown }>(),
  cursor: 0,
  pendingEffects: [] as Array<{ idx: number; run: () => void | (() => void) }>,
  cleanups: new Map<number, () => void>(),
};

function resetHooks() {
  for (const c of hookState.cleanups.values()) c();
  hookState.slots = [];
  hookState.refs.clear();
  hookState.cursor = 0;
  hookState.pendingEffects = [];
  hookState.cleanups.clear();
}

function flushEffects() {
  for (const eff of hookState.pendingEffects.splice(0)) {
    hookState.cleanups.get(eff.idx)?.();
    const c = eff.run();
    if (typeof c === 'function') hookState.cleanups.set(eff.idx, c);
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

import { useAdminPlanForm } from '../app/admin/use-admin-plan-form.js';
import { useAdminPrinterConfigForm } from '../app/admin/use-admin-printer-config-form.js';
import { useRazorpaySettingsForm } from '../app/hooks/use-razorpay-settings-form.js';

const baseStudio: Studio = {
  id: 'std_1',
  slug: 'test-shop',
  name: 'Test Shop',
  status: 'active',
  settings: { currency: 'INR', autoApproveOrders: false, isAcceptingOrders: true },
  payment: {
    enableCounterPayment: true,
    enableOnlinePayment: true,
    isRazorpayConfirmed: true,
    razorpayKeyId: 'rzp_test_existing',
  },
  createdAt: '',
  updatedAt: '',
};

describe('Razorpay Verify & Save and Admin Unsaved Forms (#224)', () => {
  beforeEach(() => resetHooks());
  afterEach(() => vi.unstubAllGlobals());

  it('preserves valid Razorpay state on failure and clears dirty state on Verify & Save success', async () => {
    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
    let failVerify = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        if (String(url).includes('/verify-razorpay')) {
          return failVerify
            ? new Response(JSON.stringify({ message: 'Invalid credentials' }), { status: 400 })
            : new Response(JSON.stringify({ isConfirmed: true, message: 'Verified' }), {
                status: 200,
              });
        }
        return new Response(
          JSON.stringify({
            studio: {
              ...baseStudio,
              payment: { ...baseStudio.payment, razorpayKeyId: 'rzp_test_new' },
            },
            role: 'studio_owner',
            permissions: [],
          }),
          { status: 200 }
        );
      })
    );

    const onSynced = vi.fn();
    hookState.cursor = 0;
    let pay = useRazorpaySettingsForm({
      studioId: 'std_1',
      initialKeyId: 'rzp_test_existing',
      initialConfirmed: true,
      studio: baseStudio,
      onStudioSynced: onSynced,
    });
    flushEffects();
    pay.setKeyId('rzp_test_new');
    pay.setKeySecret('wrong_secret');
    hookState.cursor = 0;
    pay = useRazorpaySettingsForm({
      studioId: 'std_1',
      initialKeyId: 'rzp_test_existing',
      initialConfirmed: true,
      studio: baseStudio,
      onStudioSynced: onSynced,
    });
    expect(pay.hasUnsavedChanges).toBe(true);
    expect(await pay.verifyAndSave()).toBe(false);

    hookState.cursor = 0;
    pay = useRazorpaySettingsForm({
      studioId: 'std_1',
      initialKeyId: 'rzp_test_existing',
      initialConfirmed: true,
      studio: baseStudio,
      onStudioSynced: onSynced,
    });
    expect(pay.isConfirmed).toBe(true);
    expect(pay.hasUnsavedChanges).toBe(true);
    expect(pay.notice?.kind).toBe('error');

    failVerify = false;
    pay.setKeySecret('good_secret_123');
    hookState.cursor = 0;
    pay = useRazorpaySettingsForm({
      studioId: 'std_1',
      initialKeyId: 'rzp_test_existing',
      initialConfirmed: true,
      studio: baseStudio,
      onStudioSynced: onSynced,
    });
    expect(await pay.verifyAndSave()).toBe(true);
    hookState.cursor = 0;
    pay = useRazorpaySettingsForm({
      studioId: 'std_1',
      initialKeyId: 'rzp_test_existing',
      initialConfirmed: true,
      studio: baseStudio,
      onStudioSynced: onSynced,
    });
    expect(pay.hasUnsavedChanges).toBe(false);
    expect(pay.keySecret).toBe('');
    expect(onSynced).toHaveBeenCalledTimes(1);
  });

  it('preserves Admin Printer draft edits across customPaperSizes updates and tracks Admin Plan dirty state', () => {
    const printer: AdminPrinterConfigItem = {
      id: 'prn_1',
      studioId: 'std_1',
      name: 'Canon',
      driverName: 'Canon',
      role: 'primary',
      isColorSupported: true,
      printMode: 'both',
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      capabilityProvenance: 'manual_verified',
      status: 'online',
      isDefaultOsPrinter: true,
      isEnabled: true,
      assignmentType: 'agent_discovered',
      customPaperSizes: [],
      lastSeenAt: '',
    };
    hookState.cursor = 0;
    let adminPrn = useAdminPrinterConfigForm({ printer, onSave: vi.fn() });
    flushEffects();
    adminPrn.toggleSize('A3');
    hookState.cursor = 0;
    adminPrn = useAdminPrinterConfigForm({ printer, onSave: vi.fn() });
    expect(adminPrn.hasUnsavedChanges).toBe(true);

    const updatedPrinter: AdminPrinterConfigItem = {
      ...printer,
      customPaperSizes: [
        {
          id: 'cps_1',
          studioId: 'std_1',
          printerId: 'prn_1',
          name: 'Poster',
          width: 12,
          height: 18,
          unit: 'in',
          isEnabled: true,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    hookState.cursor = 0;
    adminPrn = useAdminPrinterConfigForm({ printer: updatedPrinter, onSave: vi.fn() });
    flushEffects();
    expect(adminPrn.sizes).toEqual(['A4', 'A3']);
    expect(adminPrn.hasUnsavedChanges).toBe(true);

    resetHooks();
    hookState.cursor = 0;
    let planForm = useAdminPlanForm({ plan: null, onSaved: vi.fn() });
    expect(planForm.hasUnsavedChanges).toBe(false);
    planForm.setName('Pro Monthly');
    hookState.cursor = 0;
    planForm = useAdminPlanForm({ plan: null, onSaved: vi.fn() });
    expect(planForm.hasUnsavedChanges).toBe(true);
    planForm.resetDraft();
    hookState.cursor = 0;
    planForm = useAdminPlanForm({ plan: null, onSaved: vi.fn() });
    expect(planForm.hasUnsavedChanges).toBe(false);
  });
});
