import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OperatorPortalHeader } from '../app/components/operator-portal-header.js';
import { OperatorStudioHub, SHOP_MENU_TABS } from '../app/components/operator-studio-hub.js';
import { PortalModals } from '../app/components/portal-modals.js';
import PortalPage from '../app/portal/page.js';

vi.mock('next/dynamic', async () => {
  const [
    { AgentPairingModal },
    { PrinterPageSetupView },
    { ProfileSettingsView },
    { SetupWizardModal },
    { ShopPaymentModal },
    { StaffManagementModal },
    { StudioQrModal },
    { StudioSubscriptionModal },
    { UserProfileModal },
    { OwnerRegisterForm },
  ] = await Promise.all([
    import('../app/components/agent-pairing-modal.js'),
    import('../app/components/printer-page-setup-view.js'),
    import('../app/components/profile-settings-view.js'),
    import('../app/components/setup-wizard-modal.js'),
    import('../app/components/shop-payment-modal.js'),
    import('../app/components/staff-management-modal.js'),
    import('../app/components/studio-qr-modal.js'),
    import('../app/components/studio-subscription-modal.js'),
    import('../app/components/user-profile-modal.js'),
    import('../app/components/owner-register-form.js'),
  ]);
  const map: Array<[string, unknown]> = [
    ['agent-pairing-modal', AgentPairingModal],
    ['printer-page-setup-view', PrinterPageSetupView],
    ['profile-settings-view', ProfileSettingsView],
    ['setup-wizard-modal', SetupWizardModal],
    ['shop-payment-modal', ShopPaymentModal],
    ['staff-management-modal', StaffManagementModal],
    ['studio-qr-modal', StudioQrModal],
    ['studio-subscription-modal', StudioSubscriptionModal],
    ['user-profile-modal', UserProfileModal],
    ['owner-register-form', OwnerRegisterForm],
  ];
  return {
    default: (loader: () => Promise<unknown>) => {
      const src = loader.toString();
      return map.find(([key]) => src.includes(key))?.[1] ?? (() => null);
    },
  };
});
import { signOutToHome } from './auth-client.js';
import { DEFAULT_SERVICE_BINARY_NAME } from './printer-client.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Shop Portal Shell, Menu Persistence, Agent Actions & Sign-Out', () => {
  it('OperatorPortalHeader preserves shop name, removes Back to Dashboard, and suppresses duplicate Sign Out when hideSignOut is true', () => {
    const portalHeaderHtml = renderToStaticMarkup(
      React.createElement(OperatorPortalHeader, {
        userName: 'Kalyan V M',
        userEmail: 'pappuga@gmail.com',
        isPlatformAdmin: false,
        logoutLoading: false,
        onLogout: vi.fn(),
        hideSignOut: true,
        studioName: 'Vikram Mobiles',
      })
    );
    expect(portalHeaderHtml).toContain('Vikram Mobiles');
    expect(portalHeaderHtml).not.toContain('Signed in as');
    expect(portalHeaderHtml).not.toContain('My Profile');
    expect(portalHeaderHtml).not.toContain('← Dashboard');
    expect(portalHeaderHtml).not.toContain('Sign Out');

    const modalHeaderHtml = renderToStaticMarkup(
      React.createElement(OperatorPortalHeader, {
        userName: 'Kalyan V M',
        userEmail: 'pappuga@gmail.com',
        isPlatformAdmin: false,
        logoutLoading: false,
        onLogout: vi.fn(),
        hideSignOut: false,
        studioName: 'Vikram Mobiles',
      })
    );
    expect(modalHeaderHtml).toContain('Sign Out');
    expect(modalHeaderHtml).toContain(`/downloads/windows-service/${DEFAULT_SERVICE_BINARY_NAME}`);
    expect(modalHeaderHtml).toContain(`download="${DEFAULT_SERVICE_BINARY_NAME}"`);
    expect(modalHeaderHtml).toContain('<svg');
    expect(modalHeaderHtml).not.toContain('📥');
    expect(modalHeaderHtml).toContain('Download');
  });

  it('OperatorStudioHub renders KPI summary bar, 8 clean menu tabs, active Orders state, and zero offline alert banner', () => {
    const html = renderToStaticMarkup(
      React.createElement(OperatorStudioHub, {
        studioId: 'std_vikram',
        activeView: 'orders',
        onNavigate: vi.fn(),
      })
    );

    expect(html).toContain('Orders');
    expect(html).toContain('Cash');
    expect(html).toContain('Pending');
    expect(html).toContain('Pages');
    expect(html).not.toContain('Printing is Currently Offline');
    expect(html).not.toContain('Windows Print Agent is running');
    expect(html).not.toContain('📄');
    expect(html).not.toContain('🖨️');
    expect(html).not.toContain('⚡');

    expect(SHOP_MENU_TABS.map((t) => t.label)).toEqual([
      'Orders',
      'Printers',
      'QR Stand',
      'Payments',
      'Subscription',
      'Staff',
      'Profile & Settings',
      'Setup Guide',
    ]);
    expect(html).toContain('id="portal-tab-orders"');
    expect(html).toContain('id="portal-tab-profile"');
    expect(html).not.toContain('id="portal-tab-user_profile"');
    expect(html).toContain('aria-selected="true"');
    expect(html).not.toContain('portal-menu-action');
    expect(html).not.toContain('>Pair<');
  });

  it('PortalModals renders every section inline inside tabpanel when inShell is true', () => {
    const sampleUser = {
      id: 'usr_1',
      email: 'pappuga@gmail.com',
      name: 'Kalyan V M',
      status: 'active' as const,
      createdAt: '',
      updatedAt: '',
    };
    const views = [
      'orders',
      'printer_setup',
      'qr',
      'payment',
      'subscription',
      'staff',
      'profile',
      'setup',
    ] as const;
    for (const view of views) {
      const html = renderToStaticMarkup(
        React.createElement(PortalModals, {
          studioId: 'std_vikram',
          studioName: 'Vikram Mobiles',
          user: sampleUser,
          activeView: view,
          inShell: true,
          onSetupComplete: vi.fn(),
        })
      );
      expect(html).toContain('role="tabpanel"');
      expect(html).toContain(`aria-labelledby="portal-tab-${view}"`);
      expect(html).toContain('portal-section-card');
      expect(html).not.toContain('dialog-overlay');
      if (view === 'printer_setup') {
        expect(html).not.toContain('Hardware &amp; Printers Fleet');
        expect(html).not.toContain('Download Print Service (.exe)');
      }
    }
  });

  it('PortalPage replaces Home link with Sign Out entry point and keeps Shop Portal brand link', () => {
    const html = renderToStaticMarkup(React.createElement(PortalPage));
    expect(html).toContain('SnapPrint');
    expect(html).toContain('Shop Portal');
    expect(html).not.toContain('← Home');

    const pageSource = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/portal/page.tsx'),
      'utf8'
    );
    expect(pageSource).toContain('signOutToHome');
    expect(pageSource).toContain('hideHeaderSignOut');
    expect(pageSource).toContain('Sign Out');
  });

  it('OperatorPortal uses URL-driven tab route defaulting to Orders, keeps summary & menu persistent, and deletes orphaned offline banner', () => {
    const portalSource = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/components/operator-portal.tsx'),
      'utf8'
    );
    expect(portalSource).toContain('usePortalTabRoute(printerNavGuardRef)');
    expect(portalSource).not.toContain("useState<OperatorView>('orders')");
    expect(portalSource).toContain('useOperatorSession(onAuthChange)');
    expect(portalSource).toContain('<OperatorStudioHub');
    expect(portalSource).toContain('<PortalModals');
    expect(portalSource).not.toContain("activeView === 'hub'");

    const orphanedBannerPath = path.resolve(
      process.cwd(),
      'apps/web/app/components/offline-hardware-alert-banner.tsx'
    );
    expect(fs.existsSync(orphanedBannerPath)).toBe(false);
  });

  it('signOutToHome revokes session via POST /auth/logout and redirects to / (never /operator)', async () => {
    const replaceMock = vi.fn();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { location: { replace: replaceMock } };

    try {
      let capturedMethod = '';
      const mockFetch = async (_url: string | URL | Request, init?: RequestInit) => {
        capturedMethod = init?.method || '';
        return new Response(JSON.stringify({ message: 'Logged out successfully' }), {
          status: 200,
        });
      };

      await signOutToHome(mockFetch as unknown as typeof fetch);
      expect(capturedMethod).toBe('POST');
      expect(replaceMock).toHaveBeenCalledTimes(1);
      expect(replaceMock).toHaveBeenCalledWith('/');
      expect(replaceMock).not.toHaveBeenCalledWith('/operator');

      replaceMock.mockClear();
      const errFetch = async () =>
        new Response(JSON.stringify({ message: 'Logout failed' }), { status: 500 });
      await expect(signOutToHome(errFetch as unknown as typeof fetch)).rejects.toThrow(
        'Logout failed'
      );
      expect(replaceMock).not.toHaveBeenCalled();
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });
});
