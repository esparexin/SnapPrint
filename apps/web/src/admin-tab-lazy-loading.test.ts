import { describe, expect, it } from 'vitest';
import { getTabFetchRequirements } from '../app/admin/use-admin-portal-data';

describe('Admin Portal Tab-Aware Lazy Loading Requirements', () => {
  it('requires metrics, studios, and audit logs for overview tab, but skips users', () => {
    const req = getTabFetchRequirements('overview');
    expect(req).toEqual({
      needsMetrics: true,
      needsStudios: true,
      needsAudit: true,
      needsUsers: false,
    });
  });

  it('requires metrics and studios for studios tab, skipping audit and users', () => {
    const req = getTabFetchRequirements('studios');
    expect(req).toEqual({
      needsMetrics: true,
      needsStudios: true,
      needsAudit: false,
      needsUsers: false,
    });
  });

  it('requires only studios for subscriptions tab, skipping metrics, audit, and users', () => {
    const req = getTabFetchRequirements('subscriptions');
    expect(req).toEqual({
      needsMetrics: false,
      needsStudios: true,
      needsAudit: false,
      needsUsers: false,
    });
  });

  it('requires nothing from portal data for self-contained plans tab', () => {
    const req = getTabFetchRequirements('plans');
    expect(req).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsAudit: false,
      needsUsers: false,
    });
  });

  it('requires only users for users tab, skipping metrics, studios, and audit', () => {
    const req = getTabFetchRequirements('users');
    expect(req).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsAudit: false,
      needsUsers: true,
    });
  });

  it('requires only audit logs for audit tab, skipping metrics, studios, and users', () => {
    const req = getTabFetchRequirements('audit');
    expect(req).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsAudit: true,
      needsUsers: false,
    });
  });
});
