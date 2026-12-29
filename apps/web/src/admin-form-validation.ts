import {
  CreatePlatformAdminUserRequestSchema,
  CreateSubscriptionPlanRequestSchema,
  UpdateSubscriptionPlanRequestSchema,
} from '@snapprint/contracts';
import { formatIndianMobileE164, validateOptionalIndianMobile } from '@snapprint/domain';
import { extractFormApiError, type FieldErrorMap, mapIssuesToFieldErrors } from './form-validation';

export type CreateAdminFieldKey = 'name' | 'email' | 'phone';
export const CREATE_ADMIN_FIELD_ORDER: readonly CreateAdminFieldKey[] = ['name', 'email', 'phone'];
export const CREATE_ADMIN_FIELD_MAP: Readonly<Record<string, CreateAdminFieldKey>> = {
  name: 'name',
  email: 'email',
  phone: 'phone',
};

export function validateCreateAdminDraft(name: string, email: string, phone: string) {
  const mobileErr = validateOptionalIndianMobile(phone);
  const candidate = {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    phone: !mobileErr && phone.trim() ? formatIndianMobileE164(phone) : undefined,
  };
  const parsed = CreatePlatformAdminUserRequestSchema.safeParse(candidate);
  const fieldErrors: FieldErrorMap<CreateAdminFieldKey> = parsed.success
    ? {}
    : mapIssuesToFieldErrors(parsed.error.issues, CREATE_ADMIN_FIELD_MAP).fieldErrors;
  if (mobileErr) fieldErrors.phone = mobileErr;
  if (!parsed.success || mobileErr) return { ok: false as const, fieldErrors };
  return { ok: true as const, data: parsed.data };
}

export function extractCreateAdminError(err: unknown) {
  return extractFormApiError<CreateAdminFieldKey>(err, 'Failed to provision platform admin user', {
    fieldMap: CREATE_ADMIN_FIELD_MAP,
  });
}

export type AdminPlanFieldKey = 'id' | 'name' | 'durationDays' | 'priceRupees';
export const PLAN_FIELD_ORDER: readonly AdminPlanFieldKey[] = [
  'id',
  'name',
  'durationDays',
  'priceRupees',
];
export const PLAN_FIELD_MAP: Readonly<Record<string, AdminPlanFieldKey>> = {
  id: 'id',
  name: 'name',
  durationDays: 'durationDays',
  priceRupees: 'priceRupees',
};

export function buildInitialAdminPlanState(
  plan: {
    id: string;
    name: string;
    durationDays: number;
    priceRupees: number;
    category?: string;
    intervalMonths?: number;
    isActive: boolean;
  } | null
) {
  return {
    id: plan?.id || '',
    name: plan?.name || '',
    durationDays: plan?.durationDays ? String(plan.durationDays) : '30',
    priceRupees: plan ? String(plan.priceRupees) : '0',
    category: (plan?.category || 'paid') as 'free' | 'paid',
    intervalMonths: plan?.intervalMonths ? String(plan.intervalMonths) : '1',
    isActive: plan ? plan.isActive : true,
  };
}

export function validateAdminPlanDraft(params: {
  isEditing: boolean;
  id: string;
  name: string;
  durationDays: string;
  priceRupees: string;
  category: 'free' | 'paid';
  intervalMonths: string;
  isActive: boolean;
}) {
  const days = parseInt(params.durationDays, 10);
  const price = parseInt(params.priceRupees, 10);
  const nextErrors: FieldErrorMap<AdminPlanFieldKey> = {};
  if (!params.isEditing && !params.id.trim()) nextErrors.id = 'Plan identifier is required.';
  if (!params.name.trim()) nextErrors.name = 'Plan name is required.';
  if (isNaN(days) || days <= 0 || days > 3650) nextErrors.durationDays = 'Enter 1–3650 days.';
  if (isNaN(price) || price < 0 || price > 1000000) {
    nextErrors.priceRupees = 'Enter ₹0–₹10,00,000.';
  }
  if (Object.keys(nextErrors).length > 0) {
    return { ok: false as const, fieldErrors: nextErrors, formError: null };
  }

  const payload = {
    name: params.name.trim(),
    durationDays: days,
    priceRupees: price,
    category: params.category,
    intervalMonths: params.intervalMonths ? parseInt(params.intervalMonths, 10) : undefined,
    isActive: params.isActive,
  };
  const check = params.isEditing
    ? UpdateSubscriptionPlanRequestSchema.safeParse(payload)
    : CreateSubscriptionPlanRequestSchema.safeParse({
        ...payload,
        id: params.id.trim().toLowerCase(),
      });
  if (!check.success) {
    const mapped = mapIssuesToFieldErrors(check.error.issues, PLAN_FIELD_MAP);
    return { ok: false as const, fieldErrors: mapped.fieldErrors, formError: mapped.formError };
  }
  return { ok: true as const, payload, createId: params.id.trim().toLowerCase() };
}

export function extractAdminPlanApiError(err: unknown) {
  return extractFormApiError<AdminPlanFieldKey>(err, 'Failed to save plan', {
    fieldMap: PLAN_FIELD_MAP,
  });
}
