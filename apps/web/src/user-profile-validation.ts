import { UserAddress } from '@snapprint/contracts';
import { normalizeAddress, validateOptionalIndianMobile, validatePincode } from '@snapprint/domain';

export interface UserProfileDraft {
  name: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
}

export function validateAndBuildUserProfilePayload(
  draft: UserProfileDraft
):
  | { ok: true; payload: { name: string; phone: string | null; address: UserAddress | null } }
  | { ok: false; error: string } {
  const mobileErr = validateOptionalIndianMobile(draft.phone);
  if (mobileErr) return { ok: false, error: mobileErr };

  const hasAddress = Boolean(
    draft.addressLine1.trim() || draft.city.trim() || draft.state.trim() || draft.pincode.trim()
  );
  if (hasAddress) {
    if (
      !draft.addressLine1.trim() ||
      !draft.city.trim() ||
      !draft.state.trim() ||
      !draft.pincode.trim()
    ) {
      return {
        ok: false,
        error: 'Please complete all required address fields (Street, City, State, and PIN code).',
      };
    }
    if (!validatePincode(draft.pincode)) {
      return { ok: false, error: 'Pincode must be exactly 6 digits.' };
    }
  }
  const address: UserAddress | null = hasAddress
    ? normalizeAddress({
        addressLine1: draft.addressLine1,
        addressLine2: draft.addressLine2,
        city: draft.city,
        state: draft.state,
        pincode: draft.pincode,
      })
    : null;
  return {
    ok: true,
    payload: { name: draft.name.trim(), phone: draft.phone.trim() || null, address },
  };
}
