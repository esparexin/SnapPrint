import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPERATOR_VIEWS } from '../app/components/operator-portal-styles.js';
import { SHOP_MENU_TABS } from '../app/components/operator-studio-hub.js';
import {
  buildPortalTabUrl,
  DEFAULT_OPERATOR_VIEW,
  getPortalTabServerSnapshot,
  getPortalTabSnapshot,
  navigatePortalTab,
  parseOperatorTab,
  PortalRouteContext,
  processPortalPopState,
  subscribePortalTabRoute,
} from '../app/hooks/use-portal-tab-route.js';

interface FakeWindow {
  location: { pathname: string; search: string; hash: string };
  history: { pushState: (data: unknown, unused: string, url?: string | URL | null) => void };
  addEventListener: (type: string, fn: () => void) => void;
  removeEventListener: (type: string, fn: () => void) => void;
  dispatchPopState: (nextUrl: string) => void;
  pushCalls: string[];
}

function createFakeWindow(initialUrl = '/portal'): FakeWindow {
  const applyUrl = (url: string) => {
    const parsed = new URL(url, 'http://localhost');
    win.location.pathname = parsed.pathname;
    win.location.search = parsed.search;
    win.location.hash = parsed.hash;
  };
  const popListeners = new Set<() => void>();
  const win: FakeWindow = {
    location: { pathname: '/portal', search: '', hash: '' },
    pushCalls: [],
    history: {
      pushState: (_data, _unused, url) => {
        if (typeof url === 'string') {
          win.pushCalls.push(url);
          applyUrl(url);
        }
      },
    },
    addEventListener: (type, fn) => {
      if (type === 'popstate') popListeners.add(fn);
    },
    removeEventListener: (type, fn) => {
      if (type === 'popstate') popListeners.delete(fn);
    },
    dispatchPopState: (nextUrl) => {
      applyUrl(nextUrl);
      for (const fn of popListeners) fn();
    },
  };
  applyUrl(initialUrl);
  return win;
}

describe('Portal URL Tab Route SSOT (Issue #198)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('covers all SHOP_MENU_TABS in OPERATOR_VIEWS and parses every tab consistently', () => {
    expect(OPERATOR_VIEWS).toHaveLength(SHOP_MENU_TABS.length);
    expect(new Set(OPERATOR_VIEWS)).toEqual(new Set(SHOP_MENU_TABS.map((t) => t.id)));
    expect(getPortalTabServerSnapshot()).toBe(DEFAULT_OPERATOR_VIEW);

    for (const view of OPERATOR_VIEWS) {
      expect(parseOperatorTab(`?tab=${view}`)).toBe(view);
      expect(buildPortalTabUrl('/portal', '', '', view)).toBe(`/portal?tab=${view}`);
    }
    // Backward-compatible mapping for legacy Profile tab bookmarks
    expect(parseOperatorTab('?tab=user_profile')).toBe('profile');
  });

  it('defaults missing or invalid ?tab values to orders without redirect loops and preserves unrelated params', () => {
    expect(parseOperatorTab('')).toBe('orders');
    expect(parseOperatorTab('?action=register')).toBe('orders');
    expect(parseOperatorTab('?tab=')).toBe('orders');
    expect(parseOperatorTab('?tab=nonexistent')).toBe('orders');
    expect(parseOperatorTab('?tab=PRINTER_SETUP')).toBe('orders');

    expect(buildPortalTabUrl('/portal', '?action=register&foo=bar', '#sec', 'printer_setup')).toBe(
      '/portal?action=register&foo=bar&tab=printer_setup#sec'
    );

    const win = createFakeWindow('/portal?tab=invalid&action=register');
    vi.stubGlobal('window', win);
    expect(getPortalTabSnapshot()).toBe('orders');
    // Navigating to 'orders' when already resolved to 'orders' does not push or loop
    navigatePortalTab('orders', null);
    expect(win.pushCalls).toEqual([]);
  });

  it('notifies subscribers immediately on pushState and handles browser Back/Forward popstate', () => {
    const win = createFakeWindow('/portal');
    vi.stubGlobal('window', win);

    const guardRef = { current: null as ((run: () => void) => void) | null };
    const ctx: PortalRouteContext = {
      committedView: 'orders',
      committedHref: '/portal',
      guardRef,
    };

    const listener = vi.fn();
    const unsub = subscribePortalTabRoute(listener);
    expect(getPortalTabSnapshot()).toBe('orders');

    navigatePortalTab('printer_setup', ctx);
    expect(win.location.search).toBe('?tab=printer_setup');
    expect(getPortalTabSnapshot()).toBe('printer_setup');
    expect(listener).toHaveBeenCalledTimes(1);

    navigatePortalTab('payment', ctx);
    expect(win.location.search).toBe('?tab=payment');
    expect(getPortalTabSnapshot()).toBe('payment');
    expect(listener).toHaveBeenCalledTimes(2);

    // Simulate browser Back -> printer_setup -> orders, then Forward -> printer_setup
    win.dispatchPopState('/portal?tab=printer_setup');
    processPortalPopState(ctx);
    expect(getPortalTabSnapshot()).toBe('printer_setup');

    win.dispatchPopState('/portal');
    processPortalPopState(ctx);
    expect(getPortalTabSnapshot()).toBe('orders');

    win.dispatchPopState('/portal?tab=printer_setup');
    processPortalPopState(ctx);
    expect(getPortalTabSnapshot()).toBe('printer_setup');
    unsub();
  });

  it('protects unsaved printer settings on browser popstate navigation and resumes when confirmed', () => {
    const win = createFakeWindow('/portal?tab=printer_setup');
    vi.stubGlobal('window', win);

    let pendingRun: (() => void) | null = null;
    const guardRef = {
      current: (run: () => void) => {
        pendingRun = run;
      },
    };
    const ctx: PortalRouteContext = {
      committedView: 'printer_setup',
      committedHref: '/portal?tab=printer_setup',
      guardRef,
    };

    const listener = vi.fn();
    const unsub = subscribePortalTabRoute(listener);

    // User clicks browser Back to /portal?tab=orders while printer form is dirty
    win.location.search = '?tab=orders';
    processPortalPopState(ctx);

    // URL must be restored to printer_setup and subscribers must NOT switch away
    expect(win.location.search).toBe('?tab=printer_setup');
    expect(getPortalTabSnapshot()).toBe('printer_setup');
    expect(listener).not.toHaveBeenCalled();
    expect(pendingRun).not.toBeNull();

    // User confirms Discard / Save -> transition executes cleanly
    pendingRun!();
    expect(win.location.search).toBe('?tab=orders');
    expect(getPortalTabSnapshot()).toBe('orders');
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();
  });

  it('supports direct URL entry and allows seamless popstate when printer guard has no unsaved changes', () => {
    const win = createFakeWindow('/portal?tab=subscription');
    vi.stubGlobal('window', win);
    expect(getPortalTabSnapshot()).toBe('subscription');

    const ctx: PortalRouteContext = {
      committedView: 'printer_setup',
      committedHref: '/portal?tab=printer_setup',
      guardRef: { current: (run) => run() },
    };

    win.location.search = '?tab=staff';
    const listener = vi.fn();
    const unsub = subscribePortalTabRoute(listener);
    processPortalPopState(ctx);

    expect(getPortalTabSnapshot()).toBe('staff');
    expect(win.pushCalls).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();
  });
});
