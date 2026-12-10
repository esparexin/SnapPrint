import { validateOptionalIndianMobile } from '@snapprint/domain';

export interface UserProfileDraft {
  name: string;
  phone: string;
}

export function validateAndBuildUserProfilePayload(
  draft: UserProfileDraft
): { ok: true; payload: { name: string; phone: string | null } } | { ok: false; error: string } {
  if (!draft.name.trim()) {
    return { ok: false, error: 'Full name is required.' };
  }
  const mobileErr = validateOptionalIndianMobile(draft.phone);
  if (mobileErr) return { ok: false, error: mobileErr };

  return {
    ok: true,
    payload: { name: draft.name.trim(), phone: draft.phone.trim() || null },
  };
}
