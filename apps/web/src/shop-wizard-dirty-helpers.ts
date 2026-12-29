import type { CSSProperties } from 'react';
import {
  CreateShopRequestSchema,
  PaperSize,
  ShopCapabilitiesConfig,
  UpdateShopProfileRequestSchema,
} from '@snapprint/contracts';
import { validateOptionalIndianMobile } from '@snapprint/domain';
import { DEFAULT_PRINTS_ALLOWED } from '../app/components/prints-allowed-field.js';
import {
  extractFormApiError,
  type FieldErrorMap,
  mapIssuesToFieldErrors,
} from './form-validation.js';

export const getWizardContainerStyle = (inShell: boolean): CSSProperties => ({
  background: '#ffffff',
  borderRadius: inShell ? '0' : '0.75rem',
  padding: '1.25rem',
  border: inShell ? 'none' : '1px solid #e5e7eb',
  boxShadow: inShell ? 'none' : '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
  maxHeight: inShell ? 'none' : 'min(90vh, calc(100dvh - 2rem))',
  overflowY: inShell ? 'visible' : 'auto',
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
  width: '100%',
});

export const WIZARD_PAPER_SIZES: { id: PaperSize; label: string }[] = [
  { id: 'A4', label: 'A4 (Default)' },
  { id: 'A3', label: 'A3' },
  { id: 'A5', label: 'A5' },
  { id: 'A6', label: 'A6' },
  { id: 'legal', label: 'Legal' },
  { id: 'letter', label: 'Letter' },
  { id: '4x6', label: '4×6″' },
  { id: '5x7', label: '5×7″' },
];

export function buildShopDetailsBaseline(initialValues?: {
  name?: string;
  slug?: string;
  tagline?: string;
  city?: string;
  phone?: string;
}) {
  return {
    name: initialValues?.name || '',
    slug: initialValues?.slug || '',
    tagline: initialValues?.tagline || '',
    city: initialValues?.city || '',
    phone: initialValues?.phone || '',
  };
}

export function isShopDetailsDirty(
  draft: { name: string; slug: string; tagline: string; city: string; phone: string },
  initial: { name: string; slug: string; tagline: string; city: string; phone: string }
): boolean {
  return (
    draft.name !== initial.name ||
    draft.slug !== initial.slug ||
    draft.tagline !== initial.tagline ||
    draft.city !== initial.city ||
    draft.phone !== initial.phone
  );
}

export function buildShopCapabilitiesBaseline(initialCapabilities?: ShopCapabilitiesConfig) {
  return {
    supportsColor: initialCapabilities?.supportsColor ?? true,
    supportsBw: initialCapabilities?.supportsBlackAndWhite ?? true,
    limitEnabled:
      initialCapabilities?.autoPrintMaxPages !== undefined
        ? initialCapabilities.isAutoPrintEnabled !== false
        : true,
    autoPrintMaxPages: String(initialCapabilities?.autoPrintMaxPages ?? DEFAULT_PRINTS_ALLOWED),
    paperSizes:
      initialCapabilities?.supportedPaperSizes && initialCapabilities.supportedPaperSizes.length > 0
        ? ([...initialCapabilities.supportedPaperSizes] as PaperSize[])
        : (['A4'] as PaperSize[]),
  };
}

export function isShopCapabilitiesDirty(
  draft: {
    supportsColor: boolean;
    supportsBw: boolean;
    limitEnabled: boolean;
    autoPrintMaxPages: string;
    paperSizes: readonly PaperSize[];
  },
  initial: {
    supportsColor: boolean;
    supportsBw: boolean;
    limitEnabled: boolean;
    autoPrintMaxPages: string;
    paperSizes: readonly PaperSize[];
  }
): boolean {
  const key = (l: readonly PaperSize[]) => [...l].sort().join(',');
  return (
    draft.supportsColor !== initial.supportsColor ||
    draft.supportsBw !== initial.supportsBw ||
    draft.limitEnabled !== initial.limitEnabled ||
    (draft.limitEnabled && draft.autoPrintMaxPages.trim() !== initial.autoPrintMaxPages.trim()) ||
    key(draft.paperSizes) !== key(initial.paperSizes)
  );
}

export type ShopDetailsFieldKey = 'name' | 'slug' | 'city' | 'phone' | 'tagline';

export function validateShopDetailsDraft(params: {
  name: string;
  slug: string;
  city: string;
  phone: string;
  tagline: string;
  slugSanity: { valid: boolean; reason?: string } | null;
  studioId?: string;
  defaultCapabilities?: ShopCapabilitiesConfig;
  defaultPayment?: {
    enableCounterPayment: boolean;
    enableOnlinePayment: boolean;
    isRazorpayConfirmed: boolean;
  };
}): {
  fieldErrors: FieldErrorMap<ShopDetailsFieldKey>;
  formError: string | null;
  payload: {
    name: string;
    slug: string;
    tagline?: string;
    contactPhone?: string;
    location: { city: string };
  } | null;
} {
  const { name, slug, city, phone, tagline, slugSanity, studioId } = params;
  const fieldErrors: FieldErrorMap<ShopDetailsFieldKey> = {};
  if (name.trim().length < 2) fieldErrors.name = 'Shop name must be at least 2 characters.';
  if (!slugSanity?.valid) {
    fieldErrors.slug =
      slugSanity?.reason || 'Please provide a valid slug (lowercase, letters and numbers).';
  }
  if (city.trim().length < 2) fieldErrors.city = 'City is required to activate your shop.';
  const phoneError = validateOptionalIndianMobile(phone);
  if (phoneError) fieldErrors.phone = phoneError;

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, formError: null, payload: null };
  }

  const payload = {
    name: name.trim(),
    slug: slug.trim(),
    tagline: tagline.trim() || undefined,
    contactPhone: phone.trim() || (studioId ? '' : undefined),
    location: { city: city.trim() },
  };
  const check = studioId
    ? UpdateShopProfileRequestSchema.safeParse(payload)
    : CreateShopRequestSchema.safeParse({
        ...payload,
        capabilities: params.defaultCapabilities ?? SHOP_DETAILS_DEFAULT_PAYLOAD.capabilities,
        payment: params.defaultPayment ?? SHOP_DETAILS_DEFAULT_PAYLOAD.payment,
      });

  if (!check.success) {
    const mapped = mapIssuesToFieldErrors<ShopDetailsFieldKey>(check.error.issues, {
      name: 'name',
      slug: 'slug',
      city: 'city',
      'location.city': 'city',
      contactPhone: 'phone',
      tagline: 'tagline',
    });
    return {
      fieldErrors: mapped.fieldErrors,
      formError:
        mapped.formError ||
        (Object.keys(mapped.fieldErrors).length === 0 ? 'Invalid shop details.' : null),
      payload: null,
    };
  }
  return { fieldErrors: {}, formError: null, payload };
}

export const SHOP_DETAILS_DEFAULT_PAYLOAD = {
  capabilities: {
    autoPrintMaxPages: 30,
    isAutoPrintEnabled: true,
    supportsColor: true,
    supportsBlackAndWhite: true,
    supportedPaperSizes: ['A4'] as PaperSize[],
  },
  payment: { enableCounterPayment: true, enableOnlinePayment: false, isRazorpayConfirmed: false },
};

export const SHOP_DETAILS_FIELD_ORDER: readonly ShopDetailsFieldKey[] = [
  'name',
  'city',
  'phone',
  'tagline',
];

export const SHOP_CAPABILITIES_FIELD_ORDER: readonly ('printTypes' | 'autoPrintMaxPages')[] = [
  'printTypes',
  'autoPrintMaxPages',
];

export function extractShopDetailsApiError(err: unknown) {
  return extractFormApiError<ShopDetailsFieldKey>(err, 'Failed to save shop details.', {
    fieldMap: {
      name: 'name',
      slug: 'slug',
      city: 'city',
      'location.city': 'city',
      contactPhone: 'phone',
      tagline: 'tagline',
    },
  });
}

export function extractShopCapabilitiesApiError(err: unknown) {
  return extractFormApiError<'printTypes' | 'autoPrintMaxPages'>(
    err,
    'Failed to update capabilities.',
    {
      fieldMap: {
        'capabilities.autoPrintMaxPages': 'autoPrintMaxPages',
        autoPrintMaxPages: 'autoPrintMaxPages',
      },
    }
  );
}
