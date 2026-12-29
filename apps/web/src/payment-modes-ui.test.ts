import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRender } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Studio } from '@snapprint/contracts';
import type { StudioOnboardingProfile } from '../src/studio-client.js';

const hookState = {
  slots: [] as unknown[],
  refs: new Map<number, { current: unknown }>(),
  cursor: 0,
};
function resetHooks() {
  hookState.slots = [];
  hookState.refs.clear();
  hookState.cursor = 0;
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
    useMemo: (fn: () => unknown) => fn(),
    useCallback: (fn: unknown) => fn,
    useRef: (init: unknown) => {
      const idx = hookState.cursor++;
      if (!hookState.refs.has(idx)) hookState.refs.set(idx, { current: init });
      return hookState.refs.get(idx)!;
    },
    useEffect: () => {},
  };
});

import { ShopActivationStep } from '../app/components/shop-activation-step.js';
import { ShopPaymentModal } from '../app/components/shop-payment-modal.js';
import { ShopPaymentStep } from '../app/components/shop-payment-step.js';
import { useRazorpaySettingsForm } from '../app/hooks/use-razorpay-settings-form.js';

const renderToStaticMarkup = untypedRender as (el: React.ReactElement) => string;

describe('Configurable Payment Modes UI & Hook Integration (#224)', () => {
  beforeEach(() => resetHooks());
  afterEach(() => vi.unstubAllGlobals());

  it('locks online modes when unverified, saves mode without secret when verified, and resets dirty state on revert', async () => {
    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
    const fetchMock = vi.fn(async (url: string | URL) => {
      if (String(url).includes('/verify-razorpay')) {
        return new Response(JSON.stringify({ isConfirmed: true, message: 'Verified' }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          id: 'std_1',
          slug: 'shop-1',
          name: 'Shop',
          status: 'active',
          settings: { currency: 'INR', autoApproveOrders: false },
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    // Unverified studio: Online Only locked
    hookState.cursor = 0;
    let unverified = useRazorpaySettingsForm({
      studioId: 'std_1',
      initialPayment: {
        enableCounterPayment: true,
        enableOnlinePayment: false,
        isRazorpayConfirmed: false,
      },
    });
    expect(unverified.selectedMode).toBe('cash_only');
    unverified.setSelectedMode('online_only');
    hookState.cursor = 0;
    unverified = useRazorpaySettingsForm({
      studioId: 'std_1',
      initialPayment: {
        enableCounterPayment: true,
        enableOnlinePayment: false,
        isRazorpayConfirmed: false,
      },
    });
    expect(unverified.selectedMode).toBe('cash_only');

    // Verified studio: switch Cash & Online -> Online Only -> revert clears dirty; save works without keySecret
    resetHooks();
    const verifiedStudio: Studio = {
      id: 'std_1',
      slug: 'shop-1',
      name: 'Shop 1',
      status: 'active',
      settings: {
        currency: 'INR',
        autoApproveOrders: false,
        onlinePaymentEnabled: true,
        counterPaymentEnabled: true,
      },
      payment: {
        enableCounterPayment: true,
        enableOnlinePayment: true,
        isRazorpayConfirmed: true,
        razorpayKeyId: 'rzp_test_ok',
      },
      createdAt: '',
      updatedAt: '',
    };
    const renderHook = () => (
      (hookState.cursor = 0), useRazorpaySettingsForm({ studioId: 'std_1', studio: verifiedStudio })
    );
    let form = renderHook();
    expect(form.selectedMode).toBe('cash_and_online');
    expect(form.hasUnsavedChanges).toBe(false);

    form.setSelectedMode('online_only');
    form = renderHook();
    expect(form.selectedMode).toBe('online_only');
    expect(form.hasUnsavedChanges).toBe(true);

    form.setSelectedMode('cash_and_online');
    form = renderHook();
    expect(form.hasUnsavedChanges).toBe(false);

    form.setSelectedMode('online_only');
    form = renderHook();
    expect(await form.saveAllChanges()).toBe(true);
    form = renderHook();
    expect(form.savedMode).toBe('online_only');
    expect(form.hasUnsavedChanges).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/studios/std_1'),
      expect.objectContaining({ method: 'PATCH' })
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/verify-razorpay'),
      expect.anything()
    );
  });

  it('renders context-aware primary action buttons and accurate activation summary', () => {
    resetHooks();
    const stepCashHtml = renderToStaticMarkup(
      React.createElement(ShopPaymentStep, {
        studioId: 'std_1',
        initialPayment: {
          enableCounterPayment: true,
          enableOnlinePayment: false,
          isRazorpayConfirmed: false,
        },
        onSuccess: vi.fn(),
        onBack: vi.fn(),
      })
    );
    expect(stepCashHtml).toContain('Cash Only');
    expect(stepCashHtml).toContain('Online Only');
    expect(stepCashHtml).toContain('Cash &amp; Online');
    expect(stepCashHtml).toContain('Save &amp; Continue');
    expect(stepCashHtml).not.toContain('Save Payment Settings');

    resetHooks();
    const verifiedStudio: Studio = {
      id: 'std_1',
      slug: 'shop-1',
      name: 'Shop 1',
      status: 'active',
      settings: { currency: 'INR', autoApproveOrders: false },
      payment: {
        enableCounterPayment: true,
        enableOnlinePayment: true,
        isRazorpayConfirmed: true,
        razorpayKeyId: 'rzp_test_1',
      },
      createdAt: '',
      updatedAt: '',
    };
    const modalHtml = renderToStaticMarkup(
      React.createElement(ShopPaymentModal, {
        studioId: 'std_1',
        studio: verifiedStudio,
        onClose: vi.fn(),
        onUpdated: vi.fn(),
        inShell: true,
      })
    );
    expect(modalHtml).toContain('Save Changes');
    expect(modalHtml).not.toContain('Save Payment Settings');

    resetHooks();
    const activationStudio: StudioOnboardingProfile = {
      id: 'std_1',
      slug: 'shop-1',
      name: 'Shop 1',
      status: 'onboarding',
      settings: { currency: 'INR', autoApproveOrders: false },
      location: { city: 'Pune' },
      payment: {
        enableCounterPayment: false,
        enableOnlinePayment: true,
        isRazorpayConfirmed: true,
      },
      createdAt: '',
      updatedAt: '',
    };
    const activationHtml = renderToStaticMarkup(
      React.createElement(ShopActivationStep, {
        studio: activationStudio,
        onActivated: vi.fn(),
        onBack: vi.fn(),
      })
    );
    expect(activationHtml).toContain('Online Only (Razorpay Confirmed)');
  });
});
