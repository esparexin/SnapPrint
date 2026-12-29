import { validateOptionalIndianMobile } from '@snapprint/domain';
import { validatePrintsAllowedInput } from '../app/components/prints-allowed-field.js';
import { type FieldErrorMap, extractFormApiError } from './form-validation.js';

export type ShopProfileFieldKey = 'contactPhone' | 'address' | 'autoPrintMaxPages';

export const SHOP_PROFILE_FIELD_ORDER: readonly ShopProfileFieldKey[] = [
  'contactPhone',
  'address',
  'autoPrintMaxPages',
];

export const SHOP_PROFILE_API_FIELD_MAP: Readonly<Record<string, ShopProfileFieldKey>> = {
  contactPhone: 'contactPhone',
  address: 'address',
  autoPrintMaxPages: 'autoPrintMaxPages',
  'capabilities.autoPrintMaxPages': 'autoPrintMaxPages',
};

export function validateShopProfileDraft(params: {
  contactPhone: string;
  limitEnabled: boolean;
  maxPrints: string;
}): {
  fieldErrors: FieldErrorMap<ShopProfileFieldKey>;
  limit?: number;
} {
  const fieldErrors: FieldErrorMap<ShopProfileFieldKey> = {};
  const phoneError = validateOptionalIndianMobile(params.contactPhone);
  if (phoneError) fieldErrors.contactPhone = phoneError;
  const limitCheck = validatePrintsAllowedInput(params.limitEnabled, params.maxPrints);
  if (!limitCheck.valid) fieldErrors.autoPrintMaxPages = limitCheck.error;
  return {
    fieldErrors,
    limit: limitCheck.valid ? limitCheck.limit : undefined,
  };
}

export function extractShopProfileApiError(err: unknown) {
  return extractFormApiError<ShopProfileFieldKey>(err, 'Failed to update shop profile', {
    fieldMap: SHOP_PROFILE_API_FIELD_MAP,
  });
}
