import { describe, expect, it } from 'vitest';
import {
  buildPaymentConfigForMode,
  formatAcceptedPaymentModeSummary,
  isPaymentModeSelectable,
  resolveStudioPaymentFlags,
  validateExplicitPaymentFlags,
} from './payment-modes.js';
import { resolveCustomerPaymentMethods } from './shop-lifecycle.js';

describe('Accepted Payment Modes Domain Rules (@snapprint/domain)', () => {
  it('forces cash_only when payment object exists and Razorpay is unconfirmed', () => {
    const flags = resolveStudioPaymentFlags({
      payment: {
        enableCounterPayment: false,
        enableOnlinePayment: true,
        isRazorpayConfirmed: false,
      },
      settings: {
        currency: 'INR',
        onlinePaymentEnabled: true,
        counterPaymentEnabled: false,
        paymentPolicy: 'payment_required',
      },
    });

    expect(flags).toEqual({
      mode: 'cash_only',
      enableCounterPayment: true,
      enableOnlinePayment: false,
      isRazorpayConfirmed: false,
      paymentPolicy: 'pay_at_counter',
    });
  });

  it('resolves all three modes accurately when Razorpay is confirmed', () => {
    expect(
      resolveStudioPaymentFlags({
        payment: {
          enableCounterPayment: true,
          enableOnlinePayment: false,
          isRazorpayConfirmed: true,
          razorpayKeyId: 'rzp_test_1',
        },
      }).mode
    ).toBe('cash_only');

    expect(
      resolveStudioPaymentFlags({
        payment: {
          enableCounterPayment: false,
          enableOnlinePayment: true,
          isRazorpayConfirmed: true,
          razorpayKeyId: 'rzp_test_1',
        },
      })
    ).toEqual({
      mode: 'online_only',
      enableCounterPayment: false,
      enableOnlinePayment: true,
      isRazorpayConfirmed: true,
      paymentPolicy: 'payment_required',
    });

    expect(
      resolveStudioPaymentFlags({
        payment: {
          enableCounterPayment: true,
          enableOnlinePayment: true,
          isRazorpayConfirmed: true,
          razorpayKeyId: 'rzp_test_1',
        },
      }).mode
    ).toBe('cash_and_online');
  });

  it('builds consistent payment and settings flags for each mode', () => {
    expect(buildPaymentConfigForMode('cash_only')).toEqual({
      enableCounterPayment: true,
      enableOnlinePayment: false,
      counterPaymentEnabled: true,
      onlinePaymentEnabled: false,
      paymentPolicy: 'pay_at_counter',
    });
    expect(buildPaymentConfigForMode('online_only')).toEqual({
      enableCounterPayment: false,
      enableOnlinePayment: true,
      counterPaymentEnabled: false,
      onlinePaymentEnabled: true,
      paymentPolicy: 'payment_required',
    });
    expect(buildPaymentConfigForMode('cash_and_online')).toEqual({
      enableCounterPayment: true,
      enableOnlinePayment: true,
      counterPaymentEnabled: true,
      onlinePaymentEnabled: true,
      paymentPolicy: 'payment_required',
    });
  });

  it('rejects disabling both payment methods or enabling online before Razorpay confirmation', () => {
    expect(
      validateExplicitPaymentFlags({
        counterEnabled: false,
        onlineEnabled: false,
        isRazorpayConfirmed: true,
      })
    ).toMatchObject({ valid: false, code: 'INVALID_PAYMENT_CONFIG' });

    expect(
      validateExplicitPaymentFlags({
        counterEnabled: true,
        onlineEnabled: true,
        isRazorpayConfirmed: false,
      })
    ).toMatchObject({ valid: false, code: 'RAZORPAY_NOT_CONFIRMED' });

    expect(
      validateExplicitPaymentFlags({
        counterEnabled: false,
        onlineEnabled: true,
        isRazorpayConfirmed: true,
      })
    ).toEqual({ valid: true });
  });

  it('locks online_only and cash_and_online until Razorpay is confirmed', () => {
    expect(isPaymentModeSelectable('cash_only', false)).toBe(true);
    expect(isPaymentModeSelectable('online_only', false)).toBe(false);
    expect(isPaymentModeSelectable('cash_and_online', false)).toBe(false);
    expect(isPaymentModeSelectable('online_only', true)).toBe(true);
    expect(isPaymentModeSelectable('cash_and_online', true)).toBe(true);
  });

  it('maps customer payment methods and summaries across all 3 modes', () => {
    expect(
      resolveCustomerPaymentMethods(
        resolveStudioPaymentFlags({
          payment: {
            enableCounterPayment: false,
            enableOnlinePayment: true,
            isRazorpayConfirmed: true,
          },
        })
      )
    ).toEqual(['razorpay']);

    expect(
      formatAcceptedPaymentModeSummary({
        payment: {
          enableCounterPayment: false,
          enableOnlinePayment: true,
          isRazorpayConfirmed: true,
        },
      })
    ).toBe('Online Only (Razorpay Confirmed)');
  });
});
