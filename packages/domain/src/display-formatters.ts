import type { OrderStatus, PrintJobStatus, SubscriptionPlanDefinition } from '@snapprint/contracts';

const CURRENCY_SYMBOL_MAP: Readonly<Record<string, string>> = {
  INR: '₹',
};

export interface FormatCurrencyMinorOptions {
  currency?: string;
  decimals?: number;
  trimZeroDecimals?: boolean;
  locale?: string;
}

/**
 * Formats minor currency units (e.g. paise) into a human-readable currency string.
 */
export function formatCurrencyMinor(
  amountMinor: number,
  options: FormatCurrencyMinorOptions = {}
): string {
  const { currency = 'INR', decimals = 2, trimZeroDecimals = false, locale = 'en-IN' } = options;
  const symbol = CURRENCY_SYMBOL_MAP[currency] ?? `${currency} `;
  const major = amountMinor / 100;
  if (trimZeroDecimals && Number.isInteger(major)) {
    return `${symbol}${major.toLocaleString(locale)}`;
  }
  return `${symbol}${major.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export const ORDER_STATUS_LABELS: Readonly<Record<OrderStatus, string>> = Object.freeze({
  submitted: 'Submitted',
  processing: 'Printing',
  ready: 'Ready for Pickup',
  completed: 'Completed',
  cancelled: 'Cancelled',
});

export function getOrderStatusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status as OrderStatus] ?? status;
}

export const PRINT_JOB_STATUS_LABELS: Readonly<Record<PrintJobStatus, string>> = Object.freeze({
  pending: 'Pending',
  processing: 'Printing',
  completed: 'Completed',
  failed: 'Failed',
  stalled: 'Stalled',
});

export function getPrintJobStatusLabel(status: string): string {
  return PRINT_JOB_STATUS_LABELS[status as PrintJobStatus] ?? status;
}

export const DEFAULT_PAYMENT_SETTINGS = Object.freeze({
  enableCounterPayment: true,
  enableOnlinePayment: false,
  isRazorpayConfirmed: false,
});

export const BUILT_IN_PLAN_LABELS: Readonly<Record<string, string>> = Object.freeze({
  free: 'Free Trial',
  quarterly: 'Quarterly',
  half_yearly: 'Half-Yearly',
  yearly: 'Yearly',
});

export function resolveSubscriptionPlanLabel(
  plan?: string,
  catalog?: readonly Pick<SubscriptionPlanDefinition, 'id' | 'name'>[]
): string {
  if (!plan) return 'No Plan';
  const match = catalog?.find((item) => item.id === plan);
  if (match) return match.name;
  return BUILT_IN_PLAN_LABELS[plan] ?? 'Custom Plan';
}

export function formatSubscriptionDaysRemaining(
  expiresAt?: string,
  isActive = false,
  nowMs: number = Date.now()
): string {
  if (!expiresAt) return '—';
  const diff = new Date(expiresAt).getTime() - nowMs;
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  if (isActive) {
    if (days > 1) return `${days}d remaining`;
    if (days === 1) return '1d remaining';
    return 'Expires today';
  }
  const overdue = Math.abs(days);
  return overdue === 1 ? 'Expired yesterday' : `Expired ${overdue}d ago`;
}
