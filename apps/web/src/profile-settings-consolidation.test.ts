import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Studio, User } from '@snapprint/contracts';
import { OperatorStudioHub, SHOP_MENU_TABS } from '../app/components/operator-studio-hub.js';
import { PortalMembershipStatus } from '../app/components/portal-membership-status.js';
import { ProfileSettingsView } from '../app/components/profile-settings-view.js';
import { ShopProfileModalFooter } from '../app/components/shop-profile-modal-footer.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

const sampleStudio: Studio = {
  id: 'std_secret_db_99',
  slug: 'vikram-prints',
  name: 'Vikram Prints',
  status: 'active',
  tagline: 'Fast Colour & B/W Prints',
  address: 'Shop 4, Main Road',
  settings: {
    currency: 'INR',
    autoApproveOrders: false,
    isAcceptingOrders: true,
    contactPhone: '9876543210',
  },
  capabilities: {
    autoPrintMaxPages: 40,
    isAutoPrintEnabled: true,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const sampleUser: User = {
  id: 'usr_secret_db_42',
  email: 'owner@vikramprints.in',
  name: 'Vikram Rao',
  phone: '+919876543210',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('Consolidated Profile & Settings (Issue #243)', () => {
  it('exposes one primary Profile & Settings menu entry without separate Settings or Profile tabs', () => {
    const profileTabs = SHOP_MENU_TABS.filter(
      (t) => t.label.toLowerCase().includes('profile') || t.label.toLowerCase().includes('settings')
    );
    expect(profileTabs).toEqual([{ id: 'profile', label: 'Profile & Settings' }]);

    const html = renderToStaticMarkup(
      React.createElement(OperatorStudioHub, {
        studioId: sampleStudio.id,
        activeView: 'profile',
        onNavigate: vi.fn(),
      })
    );
    expect(html).toContain('id="portal-tab-profile"');
    expect(html).toContain('Profile &amp; Settings');
    expect(html).not.toContain('id="portal-tab-user_profile"');
  });

  it('renders Shop Profile subsection with Shop Information, Order Preferences, and zero raw DB IDs', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProfileSettingsView, {
        studioId: sampleStudio.id,
        studio: sampleStudio,
        user: sampleUser,
        operatorRole: 'studio_owner',
        initialSection: 'shop',
        onClose: vi.fn(),
        onUpdatedStudio: vi.fn(),
      })
    );

    expect(html).toContain('Profile &amp; Settings');
    expect(html).toContain('id="profile-settings-tab-shop"');
    expect(html).toContain('id="profile-settings-tab-account"');
    expect(html).toContain('Vikram Prints');
    expect(html).toContain('/s/vikram-prints');
    expect(html).toContain('Shop Information');
    expect(html).toContain('Order Preferences');
    expect(html).not.toContain('id="shop-tagline-input"');
    expect(html).toContain('id="shop-name-readonly"');
    expect(html).toContain('value="Vikram Prints"');
    expect(html).toContain('id="shop-contact-phone-input"');
    expect(html).toContain('id="shop-address-input"');
    expect(html).toContain('id="shop-prints-allowed-input"');
    expect(html).toContain('Save Changes');
    expect(html).not.toContain(sampleStudio.id);
    expect(html).not.toContain(sampleUser.id);
  });

  it('renders Account & Security subsection with separated Login & Security, Danger Zone, and role-gated closure', () => {
    const ownerHtml = renderToStaticMarkup(
      React.createElement(ProfileSettingsView, {
        studioId: sampleStudio.id,
        studio: sampleStudio,
        user: sampleUser,
        operatorRole: 'studio_owner',
        initialSection: 'account',
        onClose: vi.fn(),
        onUpdatedStudio: vi.fn(),
        onUserUpdated: vi.fn(),
      })
    );

    expect(ownerHtml).toContain('Personal Details');
    expect(ownerHtml).not.toContain('Operator Address');
    expect(ownerHtml).toContain('Login &amp; Security');
    expect(ownerHtml).toContain('id="user-profile-email"');
    expect(ownerHtml).toContain('Change Login Email');
    expect(ownerHtml).toContain('Save Profile');
    expect(ownerHtml).toContain('Danger Zone');
    expect(ownerHtml).toContain('Close Account');
    expect(ownerHtml).not.toContain(sampleUser.id);
    expect(ownerHtml).not.toContain(sampleStudio.id);

    const adminHtml = renderToStaticMarkup(
      React.createElement(ProfileSettingsView, {
        studioId: sampleStudio.id,
        studio: sampleStudio,
        user: sampleUser,
        operatorRole: 'platform_admin',
        initialSection: 'account',
        onClose: vi.fn(),
        onUpdatedStudio: vi.fn(),
      })
    );
    expect(adminHtml).toContain('Change Login Email');
    expect(adminHtml).not.toContain('Close Account');
  });

  it('enforces permission boundary for studio_staff (defaults to Account & Security, read-only Shop Profile)', () => {
    const defaultStaffHtml = renderToStaticMarkup(
      React.createElement(ProfileSettingsView, {
        studioId: sampleStudio.id,
        studio: sampleStudio,
        user: sampleUser,
        operatorRole: 'studio_staff',
        onClose: vi.fn(),
        onUpdatedStudio: vi.fn(),
      })
    );
    expect(defaultStaffHtml).toContain('aria-labelledby="profile-settings-tab-account"');
    expect(defaultStaffHtml).toContain('Save Profile');

    const staffShopHtml = renderToStaticMarkup(
      React.createElement(ProfileSettingsView, {
        studioId: sampleStudio.id,
        studio: sampleStudio,
        user: sampleUser,
        operatorRole: 'studio_staff',
        initialSection: 'shop',
        onClose: vi.fn(),
        onUpdatedStudio: vi.fn(),
      })
    );
    expect(staffShopHtml).toContain('View-only access: only shop owners can update shop profile');
    expect(staffShopHtml).not.toContain('Save Changes');
  });

  it('renders loading, error with Retry, and empty user fallback states cleanly', () => {
    const loadingHtml = renderToStaticMarkup(
      React.createElement(ProfileSettingsView, {
        studioId: sampleStudio.id,
        studio: sampleStudio,
        studioLoading: true,
        initialSection: 'shop',
        onClose: vi.fn(),
        onUpdatedStudio: vi.fn(),
      })
    );
    expect(loadingHtml).toContain('Loading shop settings...');

    const errorHtml = renderToStaticMarkup(
      React.createElement(ProfileSettingsView, {
        studioId: sampleStudio.id,
        studio: sampleStudio,
        studioError: 'Network error fetching studio',
        onRetryStudio: vi.fn(),
        initialSection: 'shop',
        onClose: vi.fn(),
        onUpdatedStudio: vi.fn(),
      })
    );
    expect(errorHtml).toContain('Network error fetching studio');
    expect(errorHtml).toContain('>Retry<');

    const emptyAccountHtml = renderToStaticMarkup(
      React.createElement(ProfileSettingsView, {
        studioId: sampleStudio.id,
        studio: sampleStudio,
        initialSection: 'account',
        onClose: vi.fn(),
        onUpdatedStudio: vi.fn(),
      })
    );
    expect(emptyAccountHtml).toContain('Account details are unavailable');
  });

  it('preserves modal Cancel in standalone mode, omits inline Cancel/Discard, and preserves standalone Account Settings when no memberships', () => {
    const inlineFooter = renderToStaticMarkup(
      React.createElement(ShopProfileModalFooter, {
        saving: false,
      })
    );
    expect(inlineFooter).not.toContain('Discard Changes');
    expect(inlineFooter).not.toContain('Cancel');

    const modalFooter = renderToStaticMarkup(
      React.createElement(ShopProfileModalFooter, {
        saving: false,
        onClose: vi.fn(),
      })
    );
    expect(modalFooter).toContain('Cancel');

    const noMembershipHtml = renderToStaticMarkup(
      React.createElement(PortalMembershipStatus, {
        uiState: 'no_memberships',
        selectedStudioId: null,
        onResetStudio: vi.fn(),
        onOpenAccountSettings: vi.fn(),
      })
    );
    expect(noMembershipHtml).toContain('Account Settings');
  });
});
