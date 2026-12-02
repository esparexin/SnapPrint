import { describe, expect, it } from 'vitest';
import { mapCatalogPlansToTierOptions } from '../app/components/studio-subscription-tiers';
import {
  formatDaysRemaining,
  formatPlanLabel,
  getSubscriptionBadgeStyle,
  getSubscriptionStatusLabel,
} from '../app/admin/admin-subscription-helpers';

describe('studio-subscription-ui', () => {
  it('maps active paid catalog plans dynamically and filters inactive or free tiers', () => {
    const options = mapCatalogPlansToTierOptions([
      {
        id: 'free',
        name: 'Free Trial',
        durationDays: 30,
        priceRupees: 0,
        category: 'free',
        isActive: true,
      },
      {
        id: 'promo_31',
        name: 'Promo 31',
        durationDays: 31,
        priceRupees: 299,
        category: 'paid',
        isActive: true,
      },
      {
        id: 'retired',
        name: 'Retired',
        durationDays: 60,
        priceRupees: 499,
        category: 'paid',
        isActive: false,
      },
      {
        id: 'yearly',
        name: 'Yearly',
        durationDays: 365,
        priceRupees: 2999,
        category: 'paid',
        isActive: true,
      },
    ]);
    expect(options.map((t) => t.id)).toEqual(['promo_31', 'yearly']);
    expect(options[0]?.duration).toBe('31 Days');
    expect(options[0]?.price).toBe('₹299');
    expect(options[1]?.popular).toBe(true);
  });

  it('formats built-in and dynamic catalog plan labels correctly', () => {
    expect(formatPlanLabel('free')).toBe('Free Trial');
    expect(formatPlanLabel('quarterly')).toBe('Quarterly');
    expect(formatPlanLabel('half_yearly')).toBe('Half-Yearly');
    expect(formatPlanLabel('yearly')).toBe('Yearly');
    expect(
      formatPlanLabel('promo_31', [
        {
          id: 'promo_31',
          name: 'Promo 31-Day Special',
          durationDays: 31,
          priceRupees: 299,
          category: 'paid',
          isActive: true,
        },
      ])
    ).toBe('Promo 31-Day Special');
    expect(formatPlanLabel()).toBe('No Plan');
  });

  it('formats status labels correctly for all subscription states', () => {
    expect(getSubscriptionStatusLabel(null)).toBe('Not Enrolled');
    expect(getSubscriptionStatusLabel(undefined)).toBe('Not Enrolled');
    expect(getSubscriptionStatusLabel({ status: 'active' })).toBe('Active');
    expect(getSubscriptionStatusLabel({ status: 'expired' })).toBe('Expired');
  });

  it('formats days remaining and badge styles for active, expired, and none states', () => {
    const future = new Date(Date.now() + 10 * 86400000).toISOString();
    expect(formatDaysRemaining(future, true)).toContain('remaining');

    const past = new Date(Date.now() - 5 * 86400000).toISOString();
    expect(formatDaysRemaining(past, false)).toContain('Expired');
    expect(formatDaysRemaining()).toBe('—');

    const activeBadge = getSubscriptionBadgeStyle(true);
    expect(activeBadge.backgroundColor).toBe('#ecfdf5');

    const expiredBadge = getSubscriptionBadgeStyle(false);
    expect(expiredBadge.backgroundColor).toBe('#fef2f2');

    const noneBadge = getSubscriptionBadgeStyle('none');
    expect(noneBadge.backgroundColor).toBe('#f1f5f9');
  });
});
