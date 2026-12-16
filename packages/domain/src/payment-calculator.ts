import type { OrderPaymentStatus, OrderStatus, PaymentRecord } from '@snapprint/contracts';

export interface DerivedPaymentSummary {
  paidAmountMinor: number;
  paymentStatus: OrderPaymentStatus;
}

export function deriveOrderPaymentStatus(
  totalAmountMinor: number,
  payments: readonly Pick<PaymentRecord, 'status' | 'amountMinor'>[]
): DerivedPaymentSummary {
  const successfulPayments = payments.filter((p) => p.status === 'SUCCEEDED');
  const paidAmountMinor = successfulPayments.reduce((sum, p) => sum + p.amountMinor, 0);

  if (paidAmountMinor >= totalAmountMinor && totalAmountMinor > 0) {
    return { paidAmountMinor, paymentStatus: 'PAID' };
  }

  if (paidAmountMinor > 0) {
    return { paidAmountMinor, paymentStatus: 'PARTIALLY_PAID' };
  }

  const hasRefundedPayment = payments.some((p) => p.status === 'REFUNDED');
  if (hasRefundedPayment) {
    return { paidAmountMinor: 0, paymentStatus: 'REFUNDED' };
  }

  const hasFailedPayment = payments.some((p) => p.status === 'FAILED');
  if (hasFailedPayment) {
    return { paidAmountMinor: 0, paymentStatus: 'PAYMENT_FAILED' };
  }

  return { paidAmountMinor: 0, paymentStatus: 'UNPAID' };
}

export interface PaymentAttemptValidation {
  valid: boolean;
  error?: 'ORDER_CANCELLED' | 'ORDER_ALREADY_PAID' | 'INVALID_AMOUNT' | 'AMOUNT_EXCEEDS_REMAINING';
  remainingMinor: number;
}

export function isOrderEligibleForPayment(order: {
  status: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  totalAmountMinor?: number;
  paidAmountMinor?: number;
}): boolean {
  if (order.status === 'cancelled') {
    return false;
  }
  if (order.paymentStatus === 'PAID' || order.paymentStatus === 'REFUNDED') {
    return false;
  }
  if (
    order.totalAmountMinor !== undefined &&
    order.paidAmountMinor !== undefined &&
    order.totalAmountMinor > 0 &&
    order.paidAmountMinor >= order.totalAmountMinor
  ) {
    return false;
  }
  return true;
}

export function validatePaymentAttempt(
  order: {
    totalAmountMinor: number;
    paidAmountMinor: number;
    paymentStatus: OrderPaymentStatus;
    status?: OrderStatus;
  },
  attemptAmountMinor: number
): PaymentAttemptValidation {
  if (order.status === 'cancelled') {
    return { valid: false, error: 'ORDER_CANCELLED', remainingMinor: 0 };
  }

  const remainingMinor = Math.max(0, order.totalAmountMinor - order.paidAmountMinor);

  if (order.paymentStatus === 'PAID' || remainingMinor === 0) {
    return { valid: false, error: 'ORDER_ALREADY_PAID', remainingMinor: 0 };
  }

  if (!Number.isInteger(attemptAmountMinor) || attemptAmountMinor <= 0) {
    return { valid: false, error: 'INVALID_AMOUNT', remainingMinor };
  }

  if (attemptAmountMinor > remainingMinor) {
    return { valid: false, error: 'AMOUNT_EXCEEDS_REMAINING', remainingMinor };
  }

  return { valid: true, remainingMinor };
}

export type ParseRupeesResult =
  | { ok: true; minor: number; normalized: string }
  | { ok: false; reason: 'empty' | 'incomplete' | 'too_many_decimals' | 'invalid' };

/**
 * Parses an INR decimal input (up to 2 decimal places) into exact integer minor
 * units (paise) without floating-point multiplication drift.
 */
export function parseRupeesToMinorUnits(raw: string | number): ParseRupeesResult {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return { ok: false, reason: 'invalid' };
    return parseRupeesToMinorUnits(raw.toFixed(6).replace(/\.?0+$/, '') || '0');
  }
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, reason: 'empty' };
  if (trimmed === '.') return { ok: false, reason: 'incomplete' };
  if (!/^\d*\.?\d*$/.test(trimmed)) return { ok: false, reason: 'invalid' };

  const dotIdx = trimmed.indexOf('.');
  const rawInt = dotIdx === -1 ? trimmed : trimmed.slice(0, dotIdx);
  const rawFrac = dotIdx === -1 ? '' : trimmed.slice(dotIdx + 1);
  if (rawFrac.length > 2) return { ok: false, reason: 'too_many_decimals' };

  const normInt = rawInt === '' ? '0' : rawInt.replace(/^0+(?=\d)/, '');
  const minor = Number(normInt) * 100 + Number(rawFrac.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor) || minor < 0) return { ok: false, reason: 'invalid' };
  const normalized =
    dotIdx === -1 ? normInt : rawFrac === '' ? `${normInt}.` : `${normInt}.${rawFrac}`;
  return { ok: true, minor, normalized };
}

const EMPTY_RATE_ERR = 'Enter a valid price for all enabled rate fields before saving.';

export function getEmptyRateValidationError(
  emptyKeys: ReadonlySet<string>,
  activeSizes: readonly string[],
  supportsBw: boolean,
  supportsColor: boolean,
  supportsDuplex: boolean
): string | null {
  for (const k of emptyKeys) {
    const [sz, md, fd] = k.split(':');
    const modeOk = (md === 'black_and_white' && supportsBw) || (md === 'color' && supportsColor);
    const sideOk = fd === 'singleSidedMinor' || (fd === 'doubleSidedMinor' && supportsDuplex);
    if (activeSizes.includes(sz) && modeOk && sideOk) return EMPTY_RATE_ERR;
  }
  return null;
}

export function filterSizeEmptyKeys(emptyKeys: ReadonlySet<string>, size: string): Set<string> {
  const prefix = `${size}:`;
  return new Set(
    Array.from(emptyKeys)
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length))
  );
}

export function nextEmptyRateKeys(
  prev: ReadonlySet<string>,
  key: string,
  empty: boolean
): Set<string> {
  if (empty === prev.has(key)) return prev as Set<string>;
  const next = new Set(prev);
  if (empty) next.add(key);
  else next.delete(key);
  return next;
}
