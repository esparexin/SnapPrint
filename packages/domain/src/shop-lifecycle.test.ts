import { describe, expect, it } from 'vitest';
import {
  canActivateShop,
  canTransitionShopStatus,
  calculateOrderTotalSheets,
  evaluateOrderPrintLimit,
  formatOrderPrintLimitMessage,
  generateAutoSlug,
  isAutoPrintEligible,
  resolveCustomerPaymentMethods,
  resolveEffectiveOrderPrintLimit,
  validateSlugSanity,
} from './shop-lifecycle.js';

describe('Shop Lifecycle & Capability Domain Rules (@snapprint/domain)', () => {
  describe('generateAutoSlug', () => {
    it('converts shop names to clean lowercase hyphenated slugs', () => {
      expect(generateAutoSlug('Vikram Mobiles')).toBe('vikram-mobiles');
      expect(generateAutoSlug('Ramesh Xerox & Stationery')).toBe('ramesh-xerox-stationery');
      expect(generateAutoSlug('  Sri Krishna Prints  ')).toBe('sri-krishna-prints');
    });

    it('strips special symbols, consecutive hyphens, and outer dashes', () => {
      expect(generateAutoSlug('Fast @ Print #123!')).toBe('fast-print-123');
      expect(generateAutoSlug('--hello--world--')).toBe('hello-world');
      expect(generateAutoSlug('')).toBe('');
    });

    it('truncates slugs exceeding 48 characters cleanly without trailing hyphens', () => {
      const longName = 'A'.repeat(50) + ' ' + 'B'.repeat(10);
      const slug = generateAutoSlug(longName);
      expect(slug.length).toBeLessThanOrEqual(48);
      expect(slug.endsWith('-')).toBe(false);
    });
  });

  describe('validateSlugSanity', () => {
    it('accepts clean, formatted lowercase slugs', () => {
      expect(validateSlugSanity('sri-krishna-prints').valid).toBe(true);
      expect(validateSlugSanity('xerox-point-101').valid).toBe(true);
      expect(validateSlugSanity('abc').valid).toBe(true);
    });

    it('rejects slugs that are too short or too long', () => {
      expect(validateSlugSanity('ab').valid).toBe(false);
      expect(validateSlugSanity('a'.repeat(49)).valid).toBe(false);
    });

    it('rejects invalid characters, uppercase, and consecutive hyphens', () => {
      expect(validateSlugSanity('Sri-Krishna').valid).toBe(false);
      expect(validateSlugSanity('sri krishna').valid).toBe(false);
      expect(validateSlugSanity('sri--krishna').valid).toBe(false);
      expect(validateSlugSanity('-sri-krishna').valid).toBe(false);
      expect(validateSlugSanity('sri-krishna-').valid).toBe(false);
    });

    it('rejects reserved system keywords', () => {
      const adminCheck = validateSlugSanity('admin');
      expect(adminCheck.valid).toBe(false);
      expect(adminCheck.reason).toContain('reserved system keyword');

      expect(validateSlugSanity('police').valid).toBe(false);
      expect(validateSlugSanity('api').valid).toBe(false);
      expect(validateSlugSanity('snapprint').valid).toBe(false);
    });
  });

  describe('isAutoPrintEligible', () => {
    const defaultCaps = { isAutoPrintEnabled: true, autoPrintMaxPages: 30 };

    it('returns true when totalSheets is within the autoPrintMaxPages threshold', () => {
      expect(isAutoPrintEligible(1, defaultCaps)).toBe(true);
      expect(isAutoPrintEligible(15, defaultCaps)).toBe(true);
      expect(isAutoPrintEligible(30, defaultCaps)).toBe(true);
    });

    it('returns false when totalSheets exceeds the threshold', () => {
      expect(isAutoPrintEligible(31, defaultCaps)).toBe(false);
      expect(isAutoPrintEligible(100, defaultCaps)).toBe(false);
    });

    it('returns false when auto-print is disabled or sheets <= 0', () => {
      expect(isAutoPrintEligible(5, { isAutoPrintEnabled: false, autoPrintMaxPages: 30 })).toBe(
        false
      );
      expect(isAutoPrintEligible(0, defaultCaps)).toBe(false);
      expect(isAutoPrintEligible(-5, defaultCaps)).toBe(false);
      expect(isAutoPrintEligible(10, undefined)).toBe(false);
    });
  });

  describe('canTransitionShopStatus', () => {
    it('allows valid state machine forward and operational transitions', () => {
      expect(canTransitionShopStatus('onboarding', 'active')).toBe(true);
      expect(canTransitionShopStatus('onboarding', 'pending_review')).toBe(true);
      expect(canTransitionShopStatus('pending_review', 'active')).toBe(true);
      expect(canTransitionShopStatus('active', 'suspended')).toBe(true);
      expect(canTransitionShopStatus('suspended', 'active')).toBe(true);
      expect(canTransitionShopStatus('active', 'closed')).toBe(true);
    });

    it('disallows invalid transitions or reviving closed shops', () => {
      expect(canTransitionShopStatus('closed', 'active')).toBe(false);
      expect(canTransitionShopStatus('closed', 'onboarding')).toBe(false);
    });
  });

  describe('canActivateShop', () => {
    it('validates minimum requirements for shop activation', () => {
      const validShop = {
        name: 'Ramesh Xerox',
        slug: 'ramesh-xerox',
        city: 'Hyderabad',
      };
      const result = canActivateShop(validShop);
      expect(result.canActivate).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('detects missing requirements and reports descriptive errors', () => {
      const invalidShop = {
        name: '',
        slug: 'admin',
        city: '',
      };
      const result = canActivateShop(invalidShop);
      expect(result.canActivate).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('resolveCustomerPaymentMethods', () => {
    it('returns only counter_cash when Razorpay is unconfirmed', () => {
      const methods = resolveCustomerPaymentMethods({
        enableCounterPayment: true,
        enableOnlinePayment: true,
        isRazorpayConfirmed: false,
      });
      expect(methods).toEqual(['counter_cash']);
    });

    it('returns both counter_cash and razorpay when Razorpay is confirmed', () => {
      const methods = resolveCustomerPaymentMethods({
        enableCounterPayment: true,
        enableOnlinePayment: true,
        isRazorpayConfirmed: true,
      });
      expect(methods).toEqual(['counter_cash', 'razorpay']);
    });

    it('falls back safely to counter_cash if all methods are disabled', () => {
      const methods = resolveCustomerPaymentMethods({
        enableCounterPayment: false,
        enableOnlinePayment: false,
        isRazorpayConfirmed: false,
      });
      expect(methods).toEqual(['counter_cash']);
    });
  });

  describe('Prints Allowed limit & sheet calculation (Issue #205)', () => {
    it('treats undefined legacy capabilities or disabled limits as unlimited', () => {
      expect(resolveEffectiveOrderPrintLimit(undefined)).toBeUndefined();
      expect(
        resolveEffectiveOrderPrintLimit({ isAutoPrintEnabled: false, autoPrintMaxPages: 30 })
      ).toBeUndefined();
      expect(evaluateOrderPrintLimit(450, undefined)).toEqual({ allowed: true, totalSheets: 450 });
      expect(
        evaluateOrderPrintLimit(450, { isAutoPrintEnabled: false, autoPrintMaxPages: 30 })
      ).toEqual({ allowed: true, totalSheets: 450 });
    });

    it('enforces exact sheet boundaries for active limits', () => {
      const caps = { isAutoPrintEnabled: true, autoPrintMaxPages: 40 };
      expect(evaluateOrderPrintLimit(40, caps)).toEqual({
        allowed: true,
        limit: 40,
        totalSheets: 40,
      });
      expect(evaluateOrderPrintLimit(41, caps)).toEqual({
        allowed: false,
        limit: 40,
        totalSheets: 41,
      });
    });

    it('calculates totalSheets across multiple documents, duplex rounding, and copies', () => {
      const total = calculateOrderTotalSheets([
        {
          documentPageCount: 5,
          config: { pageSelection: 'all', sides: 'double_sided', copies: 2 },
        }, // ceil(5/2)*2 = 6
        {
          documentPageCount: 10,
          config: { pageSelection: '1-4', sides: 'single_sided', copies: 3 },
        }, // 4*3 = 12
      ]);
      expect(total).toBe(18);
    });

    it('formats limit message with store contact phone or safe fallback when absent', () => {
      expect(formatOrderPrintLimitMessage(30, '9876543210')).toBe(
        'This store allows up to 30 sheets per order. For a larger quantity, please contact the store owner at 9876543210.'
      );
      expect(formatOrderPrintLimitMessage(30)).toBe(
        'This store allows up to 30 sheets per order. For a larger quantity, please contact the store owner.'
      );
    });
  });
});
