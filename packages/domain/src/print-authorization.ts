import { ORDER_AUDIT_ACTIONS, type OrderPaymentStatus } from '@snapprint/contracts';

export interface PrintAuthorizationContext {
  orderPaymentStatus: OrderPaymentStatus;
  paymentPolicy: 'payment_required' | 'pay_at_counter';
  hasOverridePermission?: boolean;
  confirmUnpaidPrint?: boolean;
  requireConfirmForUnpaidOverride?: boolean;
}

export function canOperatorOverrideUnpaidPrint(role?: string | null): boolean {
  return role === 'studio_owner' || role === 'platform_admin';
}

export interface PrintAuthorizationResult {
  allowed: boolean;
  reason?: 'PAYMENT_REQUIRED_BEFORE_PRINT';
}

export function isOrderStartPrintAllowed(
  orderPaymentStatus: OrderPaymentStatus | undefined,
  paymentPolicy: 'payment_required' | 'pay_at_counter' | undefined,
  operatorRole?: string | null,
  fallbackWhenRoleUnknown = true
): boolean {
  return canAuthorizePrint({
    orderPaymentStatus: orderPaymentStatus ?? 'UNPAID',
    paymentPolicy: paymentPolicy ?? 'payment_required',
    hasOverridePermission:
      operatorRole !== undefined
        ? canOperatorOverrideUnpaidPrint(operatorRole)
        : fallbackWhenRoleUnknown,
  }).allowed;
}

export function canAuthorizePrint(context: PrintAuthorizationContext): PrintAuthorizationResult {
  if (context.paymentPolicy === 'pay_at_counter') {
    return { allowed: true };
  }

  // Under 'payment_required' policy, print is only allowed if the order is fully PAID
  if (context.orderPaymentStatus === 'PAID') {
    return { allowed: true };
  }

  if (
    context.hasOverridePermission &&
    (!context.requireConfirmForUnpaidOverride || context.confirmUnpaidPrint === true)
  ) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: 'PAYMENT_REQUIRED_BEFORE_PRINT',
  };
}

export function isOrderPaymentDispatchable(
  paymentStatus: OrderPaymentStatus | undefined,
  allowUnpaidOverride?: boolean
): boolean {
  const effective = paymentStatus ?? 'UNPAID';
  if (effective === 'PAID') return true;
  return Boolean(allowUnpaidOverride) && (effective === 'UNPAID' || effective === 'PARTIALLY_PAID');
}

export function hasOrderUnpaidPrintOverride(events?: ReadonlyArray<{ action?: string }>): boolean {
  return Boolean(events?.some((e) => e.action === ORDER_AUDIT_ACTIONS.UNPAID_PRINT_OVERRIDE));
}
