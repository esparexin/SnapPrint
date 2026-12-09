import type { ShopPaymentSettings, StudioSettings } from '@snapprint/contracts';

export type AcceptedPaymentMode = 'cash_only' | 'online_only' | 'cash_and_online';

export interface AcceptedPaymentModeOption {
  mode: AcceptedPaymentMode;
  label: string;
  description: string;
}

export const ACCEPTED_PAYMENT_MODE_OPTIONS: readonly AcceptedPaymentModeOption[] = [
  {
    mode: 'cash_only',
    label: 'Cash Only',
    description: 'Pay at counter (Cash / UPI)',
  },
  {
    mode: 'online_only',
    label: 'Online Only',
    description: 'Pay online via Razorpay',
  },
  {
    mode: 'cash_and_online',
    label: 'Cash & Online',
    description: 'Counter & Razorpay online',
  },
] as const;

export interface StudioPaymentStateInput {
  payment?: Partial<ShopPaymentSettings> | null;
  settings?: Partial<StudioSettings> | null;
}

export interface NormalizedPaymentFlags {
  mode: AcceptedPaymentMode;
  enableCounterPayment: boolean;
  enableOnlinePayment: boolean;
  isRazorpayConfirmed: boolean;
  paymentPolicy: 'pay_at_counter' | 'payment_required';
}

export function resolveStudioPaymentFlags(input: StudioPaymentStateInput): NormalizedPaymentFlags {
  const p = input.payment;
  const s = input.settings;
  const isRazorpayConfirmed = Boolean(p?.isRazorpayConfirmed);

  if (p && !isRazorpayConfirmed) {
    return {
      mode: 'cash_only',
      enableCounterPayment: true,
      enableOnlinePayment: false,
      isRazorpayConfirmed: false,
      paymentPolicy: 'pay_at_counter',
    };
  }

  const rawCounter = p?.enableCounterPayment ?? s?.counterPaymentEnabled ?? true;
  const rawOnline = p
    ? Boolean(p.enableOnlinePayment) && isRazorpayConfirmed
    : Boolean(s?.onlinePaymentEnabled);

  let enableCounterPayment = Boolean(rawCounter);
  const enableOnlinePayment = Boolean(rawOnline);

  if (!enableCounterPayment && !enableOnlinePayment) {
    enableCounterPayment = true;
  }

  const mode: AcceptedPaymentMode =
    enableCounterPayment && enableOnlinePayment
      ? 'cash_and_online'
      : enableOnlinePayment
        ? 'online_only'
        : 'cash_only';

  return {
    mode,
    enableCounterPayment,
    enableOnlinePayment,
    isRazorpayConfirmed,
    paymentPolicy: mode === 'cash_only' ? 'pay_at_counter' : 'payment_required',
  };
}

export function isPaymentModeSelectable(
  mode: AcceptedPaymentMode,
  isRazorpayConfirmed: boolean
): boolean {
  return mode === 'cash_only' || isRazorpayConfirmed;
}

export function buildPaymentConfigForMode(mode: AcceptedPaymentMode): {
  enableCounterPayment: boolean;
  enableOnlinePayment: boolean;
  counterPaymentEnabled: boolean;
  onlinePaymentEnabled: boolean;
  paymentPolicy: 'pay_at_counter' | 'payment_required';
} {
  const enableCounterPayment = mode === 'cash_only' || mode === 'cash_and_online';
  const enableOnlinePayment = mode === 'online_only' || mode === 'cash_and_online';
  return {
    enableCounterPayment,
    enableOnlinePayment,
    counterPaymentEnabled: enableCounterPayment,
    onlinePaymentEnabled: enableOnlinePayment,
    paymentPolicy: enableOnlinePayment ? 'payment_required' : 'pay_at_counter',
  };
}

export function validateExplicitPaymentFlags(params: {
  counterEnabled: boolean;
  onlineEnabled: boolean;
  isRazorpayConfirmed?: boolean;
}): { valid: true } | { valid: false; code: string; message: string } {
  if (!params.counterEnabled && !params.onlineEnabled) {
    return {
      valid: false,
      code: 'INVALID_PAYMENT_CONFIG',
      message: 'At least one payment method (Cash or Online) must remain enabled.',
    };
  }
  if (params.onlineEnabled && params.isRazorpayConfirmed === false) {
    return {
      valid: false,
      code: 'RAZORPAY_NOT_CONFIRMED',
      message: 'Online payments cannot be enabled until Razorpay credentials are verified.',
    };
  }
  return { valid: true };
}

export function formatAcceptedPaymentModeSummary(input: StudioPaymentStateInput): string {
  const flags = resolveStudioPaymentFlags(input);
  if (flags.mode === 'online_only') {
    return 'Online Only (Razorpay Confirmed)';
  }
  if (flags.mode === 'cash_and_online') {
    return 'Cash & Online (Pay at Counter + Razorpay Confirmed)';
  }
  return 'Cash Only (Pay at Counter)';
}
