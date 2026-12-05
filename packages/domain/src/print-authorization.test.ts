import { describe, expect, it } from 'vitest';
import { canAuthorizePrint, canOperatorOverrideUnpaidPrint } from './print-authorization.js';

describe('Print Authorization Policy', () => {
  it('allows printing when order is fully PAID under payment_required policy', () => {
    const res = canAuthorizePrint({
      orderPaymentStatus: 'PAID',
      paymentPolicy: 'payment_required',
    });
    expect(res.allowed).toBe(true);
  });

  it('rejects printing when order is UNPAID under payment_required policy', () => {
    const res = canAuthorizePrint({
      orderPaymentStatus: 'UNPAID',
      paymentPolicy: 'payment_required',
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('PAYMENT_REQUIRED_BEFORE_PRINT');
  });

  it('rejects printing when order is PARTIALLY_PAID under payment_required policy', () => {
    const res = canAuthorizePrint({
      orderPaymentStatus: 'PARTIALLY_PAID',
      paymentPolicy: 'payment_required',
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('PAYMENT_REQUIRED_BEFORE_PRINT');
  });

  it('allows printing when policy is pay_at_counter regardless of payment status', () => {
    const resUnpaid = canAuthorizePrint({
      orderPaymentStatus: 'UNPAID',
      paymentPolicy: 'pay_at_counter',
    });
    expect(resUnpaid.allowed).toBe(true);

    const resFailed = canAuthorizePrint({
      orderPaymentStatus: 'PAYMENT_FAILED',
      paymentPolicy: 'pay_at_counter',
    });
    expect(resFailed.allowed).toBe(true);
  });

  it('allows printing when operator has override permission', () => {
    const res = canAuthorizePrint({
      orderPaymentStatus: 'UNPAID',
      paymentPolicy: 'payment_required',
      hasOverridePermission: true,
    });
    expect(res.allowed).toBe(true);
  });

  it('requires explicit confirmUnpaidPrint when requireConfirmForUnpaidOverride is enabled', () => {
    const denied = canAuthorizePrint({
      orderPaymentStatus: 'UNPAID',
      paymentPolicy: 'payment_required',
      hasOverridePermission: true,
      confirmUnpaidPrint: false,
      requireConfirmForUnpaidOverride: true,
    });
    expect(denied.allowed).toBe(false);
    expect(denied.reason).toBe('PAYMENT_REQUIRED_BEFORE_PRINT');

    const allowed = canAuthorizePrint({
      orderPaymentStatus: 'UNPAID',
      paymentPolicy: 'payment_required',
      hasOverridePermission: true,
      confirmUnpaidPrint: true,
      requireConfirmForUnpaidOverride: true,
    });
    expect(allowed.allowed).toBe(true);
  });

  it('grants unpaid override only to studio_owner and platform_admin roles', () => {
    expect(canOperatorOverrideUnpaidPrint('studio_owner')).toBe(true);
    expect(canOperatorOverrideUnpaidPrint('platform_admin')).toBe(true);
    expect(canOperatorOverrideUnpaidPrint('studio_staff')).toBe(false);
    expect(canOperatorOverrideUnpaidPrint(null)).toBe(false);
    expect(canOperatorOverrideUnpaidPrint(undefined)).toBe(false);
  });
});
