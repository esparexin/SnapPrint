import {
  EmailSchema,
  OTP_LENGTH,
  OtpCodeSchema,
  UpdateUserProfileRequestSchema,
} from '@snapprint/contracts';
import {
  formatIndianMobileE164,
  validateOptionalIndianMobile,
  validateReplacementEmail,
} from '@snapprint/domain';
import { AuthApiError } from './auth-client';
import { type FieldErrorMap } from './form-validation';

export interface UserProfileDraft {
  name: string;
  phone: string;
}

export type UserProfileFieldKey = 'name' | 'phone';

export function validateUserProfileFields(draft: UserProfileDraft):
  | { ok: true; payload: { name: string; phone: string | null } }
  | {
      ok: false;
      fieldErrors: FieldErrorMap<UserProfileFieldKey>;
      formError: string | null;
    } {
  const trimmedName = draft.name.trim();
  const fieldErrors: FieldErrorMap<UserProfileFieldKey> = {};

  if (!trimmedName) {
    fieldErrors.name = 'Full name is required.';
  }
  const mobileErr = validateOptionalIndianMobile(draft.phone);
  if (mobileErr) {
    fieldErrors.phone = mobileErr;
  }

  if (fieldErrors.name || fieldErrors.phone) {
    return { ok: false, fieldErrors, formError: null };
  }

  const normalizedPhone = draft.phone.trim() ? formatIndianMobileE164(draft.phone) : null;
  const parsed = UpdateUserProfileRequestSchema.safeParse({
    name: trimmedName,
    phone: normalizedPhone,
  });
  if (!parsed.success) {
    const mapped: FieldErrorMap<UserProfileFieldKey> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (key === 'name' || key === 'phone') {
        if (!mapped[key]) mapped[key] = issue.message;
      }
    }
    if (mapped.name || mapped.phone) {
      return { ok: false, fieldErrors: mapped, formError: null };
    }
    return {
      ok: false,
      fieldErrors: {},
      formError: parsed.error.issues[0]?.message || 'Invalid profile details.',
    };
  }

  return {
    ok: true,
    payload: {
      name: parsed.data.name ?? trimmedName,
      phone: parsed.data.phone ?? null,
    },
  };
}

export function validateAndBuildUserProfilePayload(
  draft: UserProfileDraft
): { ok: true; payload: { name: string; phone: string | null } } | { ok: false; error: string } {
  const result = validateUserProfileFields(draft);
  if (result.ok) return result;
  return {
    ok: false,
    error:
      result.fieldErrors.name ||
      result.fieldErrors.phone ||
      result.formError ||
      'Invalid profile details.',
  };
}

export interface EmailChangeFlowState {
  step: 'idle' | 'verify_current' | 'enter_new' | 'verify_new' | 'completed';
  challengeId: string | null;
  maskedCurrentEmail: string;
  warnings: string[];
}

export const INITIAL_EMAIL_CHANGE_FLOW: EmailChangeFlowState = {
  step: 'idle',
  challengeId: null,
  maskedCurrentEmail: '',
  warnings: [],
};

export function focusEmailChangeField(
  target: 'otp' | 'email',
  otpRef: { current: HTMLElement | null },
  emailRef: { current: HTMLElement | null }
) {
  const el = target === 'otp' ? otpRef.current : emailRef.current;
  if (!el) return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}

export function validateEmailChangeOtp(
  otpCode: string
): { ok: true; code: string } | { ok: false; error: string } {
  const parsed = OtpCodeSchema.safeParse(otpCode);
  return parsed.success
    ? { ok: true, code: parsed.data }
    : { ok: false, error: `Please enter a valid ${OTP_LENGTH}-digit verification code.` };
}

export function validateNewEmailChangeInput(
  currentEmail: string,
  newEmail: string
): { ok: true; normalizedEmail: string } | { ok: false; error: string } {
  const parsedEmail = EmailSchema.safeParse(newEmail);
  if (!parsedEmail.success) return { ok: false, error: 'Please enter a valid email address.' };
  const diff = validateReplacementEmail(currentEmail, parsedEmail.data);
  if (!diff.valid) {
    return { ok: false, error: diff.message || 'New email must differ from current email.' };
  }
  return { ok: true, normalizedEmail: diff.normalizedEmail };
}

export function classifyEmailChangeError(
  err: unknown,
  message: string,
  target: 'otp' | 'email' | 'form'
): { field: 'otp' | 'email' | 'form'; text: string } {
  const isServerOrRateLimit =
    err instanceof AuthApiError && (err.statusCode >= 500 || err.statusCode === 429);
  if (isServerOrRateLimit || target === 'form') return { field: 'form', text: message };
  if (target === 'otp') {
    const expired =
      err instanceof AuthApiError && (err.code?.includes('EXPIRED') || /expired/i.test(message));
    return {
      field: 'otp',
      text: expired ? `${message} Please request a new code below.` : message,
    };
  }
  return { field: 'email', text: message };
}
