import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Studio, User } from '@snapprint/contracts';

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

import { PortalRouteContext, processPortalPopState } from '../app/hooks/use-portal-tab-route.js';
import { useShopProfileForm } from '../app/hooks/use-shop-profile-form.js';
import { useStudioDefaultRatesForm } from '../app/hooks/use-studio-default-rates-form.js';
import { useUserProfile } from '../app/hooks/use-user-profile.js';

const baseStudio: Studio = {
  id: 'std_1',
  slug: 'test-shop',
  name: 'Test Shop',
  status: 'active',
  tagline: 'Fast Prints',
  address: 'Main Rd',
  settings: {
    currency: 'INR',
    autoApproveOrders: false,
    isAcceptingOrders: true,
    contactPhone: '9876543210',
  },
  payment: {
    enableCounterPayment: true,
    enableOnlinePayment: true,
    isRazorpayConfirmed: true,
    razorpayKeyId: 'rzp_test_existing',
  },
  createdAt: '',
  updatedAt: '',
};

describe('Operator Portal Form Dirty State & Route Guards (#224)', () => {
  beforeEach(() => resetHooks());
  afterEach(() => vi.unstubAllGlobals());

  it('tracks dirty & revert accurately across Shop Profile, User Profile, and Fallback Rates', () => {
    hookState.cursor = 0;
    let shop = useShopProfileForm({
      studioId: 'std_1',
      studio: baseStudio,
      inShell: true,
      onUpdated: vi.fn(),
      onClose: vi.fn(),
    });
    flushEffects();
    expect(shop.hasUnsavedChanges).toBe(false);
    shop.setTagline('Edited Tagline');
    hookState.cursor = 0;
    shop = useShopProfileForm({
      studioId: 'std_1',
      studio: baseStudio,
      inShell: true,
      onUpdated: vi.fn(),
      onClose: vi.fn(),
    });
    expect(shop.hasUnsavedChanges).toBe(true);
    shop.setTagline('Fast Prints');
    hookState.cursor = 0;
    shop = useShopProfileForm({
      studioId: 'std_1',
      studio: baseStudio,
      inShell: true,
      onUpdated: vi.fn(),
      onClose: vi.fn(),
    });
    expect(shop.hasUnsavedChanges).toBe(false);

    resetHooks();
    const user: User = {
      id: 'usr_1',
      name: 'Asha',
      email: 'asha@example.com',
      phone: '9876543210',
      status: 'active',
      createdAt: '',
      updatedAt: '',
    };
    hookState.cursor = 0;
    let profile = useUserProfile({ user });
    flushEffects();
    expect(profile.hasUnsavedChanges).toBe(false);
    profile.setName('Asha K');
    hookState.cursor = 0;
    profile = useUserProfile({ user });
    expect(profile.hasUnsavedChanges).toBe(true);
    profile.resetDraft();
    hookState.cursor = 0;
    profile = useUserProfile({ user });
    expect(profile.hasUnsavedChanges).toBe(false);

    resetHooks();
    hookState.cursor = 0;
    let fallback = useStudioDefaultRatesForm({
      studioId: 'std_1',
      studio: baseStudio,
      enabledSizes: ['A4'],
    });
    flushEffects();
    expect(fallback.hasUnsavedChanges).toBe(false);
    fallback.handleToggleSize('A3');
    hookState.cursor = 0;
    fallback = useStudioDefaultRatesForm({
      studioId: 'std_1',
      studio: baseStudio,
      enabledSizes: ['A4'],
    });
    expect(fallback.hasUnsavedChanges).toBe(true);
    fallback.handleToggleSize('A3');
    hookState.cursor = 0;
    fallback = useStudioDefaultRatesForm({
      studioId: 'std_1',
      studio: baseStudio,
      enabledSizes: ['A4'],
    });
    expect(fallback.hasUnsavedChanges).toBe(false);
  });

  it('protects any edited portal tab (e.g. profile, payment) on browser popstate', () => {
    const win = {
      location: { pathname: '/portal', search: '?tab=orders', hash: '' },
      history: {
        pushState: (_d: unknown, _u: string, url?: string | URL | null) => {
          if (typeof url === 'string') {
            const p = new URL(url, 'http://localhost');
            win.location.pathname = p.pathname;
            win.location.search = p.search;
          }
        },
      },
    };
    vi.stubGlobal('window', win);
    let pending: (() => void) | null = null;
    const ctx: PortalRouteContext = {
      committedView: 'profile',
      committedHref: '/portal?tab=profile',
      guardRef: {
        current: (run) => {
          pending = run;
        },
      },
    };
    processPortalPopState(ctx);
    expect(ctx.committedView).toBe('profile');
    expect(win.location.search).toBe('?tab=profile');
    pending!();
    expect(ctx.committedView).toBe('orders');
  });
});
