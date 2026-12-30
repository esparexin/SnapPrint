import { describe, expect, it } from 'vitest';
import { buildAdminTabUrl, normalizeAdminTab, parseAdminTab } from '../app/admin/admin-tab-route';
import { getTabFetchRequirements } from '../app/admin/use-admin-portal-data';

describe('Admin Portal Tab-Aware Lazy Loading & Consolidation Requirements', () => {
  it('requires metrics and studios for overview tab, skipping audit logs and users', () => {
    const req = getTabFetchRequirements('overview');
    expect(req).toEqual({
      needsMetrics: true,
      needsStudios: true,
      needsStudioOptions: false,
      needsSubscriptions: false,
      needsAudit: false,
      needsUsers: false,
    });
  });

  it('decouples subscriptions and printers_pricing tabs from paginated directory studios', () => {
    expect(getTabFetchRequirements('subscriptions')).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsStudioOptions: false,
      needsSubscriptions: true,
      needsAudit: false,
      needsUsers: false,
    });
    expect(getTabFetchRequirements('printers_pricing')).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsStudioOptions: true,
      needsSubscriptions: false,
      needsAudit: false,
      needsUsers: false,
    });
  });

  it('requires nothing from portal data for self-contained plans tab', () => {
    const req = getTabFetchRequirements('plans');
    expect(req).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsStudioOptions: false,
      needsSubscriptions: false,
      needsAudit: false,
      needsUsers: false,
    });
  });

  it('requires only users for users tab, skipping metrics, studios, and audit', () => {
    const req = getTabFetchRequirements('users');
    expect(req).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsStudioOptions: false,
      needsSubscriptions: false,
      needsAudit: false,
      needsUsers: true,
    });
  });

  it('requires only audit logs for audit tab, skipping metrics, studios, and users', () => {
    const req = getTabFetchRequirements('audit');
    expect(req).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsStudioOptions: false,
      needsSubscriptions: false,
      needsAudit: true,
      needsUsers: false,
    });
  });

  it('maps legacy ?tab=studios deep links to consolidated overview tab and preserves valid tabs', () => {
    expect(normalizeAdminTab('studios')).toBe('overview');
    expect(normalizeAdminTab('overview')).toBe('overview');
    expect(normalizeAdminTab('audit')).toBe('audit');
    expect(normalizeAdminTab('unknown')).toBe('overview');
    expect(parseAdminTab('?tab=studios')).toBe('overview');
    expect(parseAdminTab('?tab=subscriptions')).toBe('subscriptions');
    expect(buildAdminTabUrl('/admin', '?tab=studios', '', 'overview')).toBe('/admin?tab=overview');
  });
});
