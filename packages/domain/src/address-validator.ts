export interface NormalizedAddress {
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

/**
 * Validates 6-digit Indian PIN code format.
 */
export function validatePincode(pincode: string): boolean {
  return /^\d{6}$/.test(pincode.trim());
}

/**
 * Normalizes user address input by trimming whitespace and defaulting country.
 */
export function normalizeAddress(input: {
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
}): NormalizedAddress {
  return {
    addressLine1: input.addressLine1.trim(),
    addressLine2: input.addressLine2?.trim() || undefined,
    city: input.city.trim(),
    state: input.state.trim(),
    pincode: input.pincode.trim(),
    country: (input.country || 'India').trim(),
  };
}
