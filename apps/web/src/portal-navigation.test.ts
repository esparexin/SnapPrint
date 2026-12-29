import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { hasPermission } from '@snapprint/domain';
import { OperatorStudioHub } from '../app/components/operator-studio-hub.js';
import { PortalMobileDrawer } from '../app/components/portal-mobile-drawer.js';
import { PrintQueuePanel } from '../app/components/print-queue-panel.js';
import { StaffInviteForm } from '../app/components/staff-invite-form.js';
import {
  getVisiblePortalTabs,
  isPortalViewAuthorized,
  resolveAuthorizedPortalView,
  SHOP_MENU_TABS,
} from './portal-navigation.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Phase 1 Portal Navigation, RBAC & Mobile Responsiveness', () => {
  it('filters menu tabs by role permissions and guards unauthorized deep links', () => {
    const staffCan = (p: Parameters<typeof hasPermission>[1]) => hasPermission('studio_staff', p);
    const ownerCan = (p: Parameters<typeof hasPermission>[1]) => hasPermission('studio_owner', p);

    expect(getVisiblePortalTabs(ownerCan).map((t) => t.id)).toEqual(
      SHOP_MENU_TABS.map((t) => t.id)
    );
    expect(getVisiblePortalTabs(staffCan).map((t) => t.id)).toEqual(['orders', 'qr', 'profile']);
    expect(isPortalViewAuthorized('staff', staffCan)).toBe(false);
    expect(isPortalViewAuthorized('payment', staffCan)).toBe(false);
    expect(resolveAuthorizedPortalView('staff', staffCan)).toBe('orders');
    expect(resolveAuthorizedPortalView('qr', staffCan)).toBe('qr');
  });

  it('OperatorStudioHub and PortalMobileDrawer share the same RBAC-filtered SHOP_MENU_TABS', () => {
    const staffCan = (p: Parameters<typeof hasPermission>[1]) => hasPermission('studio_staff', p);
    const hubHtml = renderToStaticMarkup(
      React.createElement(OperatorStudioHub, {
        studioId: 'std_1',
        activeView: 'orders',
        can: staffCan,
        onNavigate: vi.fn(),
      })
    );
    expect(hubHtml).toContain('Orders');
    expect(hubHtml).toContain('QR Stand');
    expect(hubHtml).toContain('Profile &amp; Settings');
    expect(hubHtml).not.toContain('Staff');
    expect(hubHtml).not.toContain('Subscription');

    const drawerHtml = renderToStaticMarkup(
      React.createElement(PortalMobileDrawer, {
        isOpen: true,
        onClose: vi.fn(),
        studioName: 'Test Print Shop',
        activeView: 'orders',
        can: staffCan,
        onNavigate: vi.fn(),
        activeMemberships: [],
        selectedStudioId: 'std_1',
        studioNames: { std_1: 'Test Print Shop' },
        onSelectStudio: vi.fn(),
        canManageOrders: false,
        canPair: false,
        onSignOut: vi.fn(),
      })
    );
    expect(drawerHtml).toContain('Test Print Shop');
    expect(drawerHtml).toContain('Orders');
    expect(drawerHtml).toContain('QR Stand');
    expect(drawerHtml).toContain('Sign Out');
    expect(drawerHtml).not.toContain('Pause Orders');
    expect(drawerHtml).not.toContain('Pair PC Agent');
    expect(drawerHtml).not.toContain('Subscription');
  });

  it('StaffInviteForm binds explicit labels for accessibility and PrintQueuePanel attaches responsive class', () => {
    const inviteHtml = renderToStaticMarkup(
      React.createElement(StaffInviteForm, {
        email: '',
        setEmail: vi.fn(),
        name: '',
        setName: vi.fn(),
        inviting: false,
        onInvite: vi.fn(),
      })
    );
    expect(inviteHtml).toContain('for="staff-invite-email"');
    expect(inviteHtml).toContain('id="staff-invite-email"');
    expect(inviteHtml).toContain('for="staff-invite-name"');
    expect(inviteHtml).toContain('id="staff-invite-name"');
    expect(inviteHtml).toContain('min-height:44px');

    const printQueueHtml = renderToStaticMarkup(
      React.createElement(PrintQueuePanel, { studioId: 'std_1', live: false })
    );
    expect(printQueueHtml).toContain('Active');
  });

  it('scopes mobile KPI visibility to Orders tab while preserving desktop KPI summary', () => {
    const ordersHubHtml = renderToStaticMarkup(
      React.createElement(OperatorStudioHub, {
        studioId: 'std_1',
        activeView: 'orders',
        onNavigate: vi.fn(),
      })
    );
    expect(ordersHubHtml).toContain('portal-kpi-grid');
    expect(ordersHubHtml).not.toContain('portal-kpi-desktop-only');

    const profileHubHtml = renderToStaticMarkup(
      React.createElement(OperatorStudioHub, {
        studioId: 'std_1',
        activeView: 'profile',
        onNavigate: vi.fn(),
      })
    );
    expect(profileHubHtml).toContain('portal-kpi-grid portal-kpi-desktop-only');
  });

  it('allows standalone shop setup for no_memberships operators while keeping studio-scoped RBAC intact', () => {
    const staffCan = (p: Parameters<typeof hasPermission>[1]) => hasPermission('studio_staff', p);
    const noMembershipCan = () => false;

    expect(resolveAuthorizedPortalView('setup', staffCan)).toBe('orders');
    expect(resolveAuthorizedPortalView('setup', noMembershipCan)).toBe('profile');
    expect(
      resolveAuthorizedPortalView('setup', noMembershipCan, { allowStandaloneSetup: true })
    ).toBe('setup');
    expect(
      resolveAuthorizedPortalView('orders', noMembershipCan, { allowStandaloneSetup: true })
    ).toBe('profile');

    const portalSource = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/components/operator-portal.tsx'),
      'utf8'
    );
    expect(portalSource).toContain("allowStandaloneSetup: authState?.uiState === 'no_memberships'");
  });
});
