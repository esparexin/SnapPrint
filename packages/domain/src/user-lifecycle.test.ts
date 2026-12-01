import { describe, expect, it } from 'vitest';
import { canCloseUserAccount } from './user-lifecycle.js';

describe('canCloseUserAccount Domain Guard', () => {
  it('prevents self-deletion by platform admins via operator portal', () => {
    const res = canCloseUserAccount({
      role: 'platform_admin',
      activeOrdersCount: 0,
      activeJobsCount: 0,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('Platform administrators cannot self-delete');
  });

  it('prevents closure when studio has active in-flight orders', () => {
    const res = canCloseUserAccount({
      role: 'studio_owner',
      activeOrdersCount: 3,
      activeJobsCount: 0,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('3 active or in-flight order(s)');
  });

  it('prevents closure when studio has queued print jobs', () => {
    const res = canCloseUserAccount({
      role: 'studio_owner',
      activeOrdersCount: 0,
      activeJobsCount: 2,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('2 active print job(s) in queue');
  });

  it('allows closure when no active orders or jobs exist', () => {
    const res = canCloseUserAccount({
      role: 'studio_owner',
      activeOrdersCount: 0,
      activeJobsCount: 0,
    });
    expect(res.allowed).toBe(true);
    expect(res.reason).toBeUndefined();
  });
});
