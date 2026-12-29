import { UpdateUserProfileRequestSchema } from '@snapprint/contracts';
import { formatIndianMobileE164, validateOptionalIndianMobile } from '@snapprint/domain';

export interface UserProfileDraft {
  name: string;
  phone: string;
}

export function validateAndBuildUserProfilePayload(
  draft: UserProfileDraft
): { ok: true; payload: { name: string; phone: string | null } } | { ok: false; error: string } {
  const trimmedName = draft.name.trim();
  if (!trimmedName) {
    return { ok: false, error: 'Full name is required.' };
  }
  const mobileErr = validateOptionalIndianMobile(draft.phone);
  if (mobileErr) return { ok: false, error: mobileErr };

  const normalizedPhone = draft.phone.trim() ? formatIndianMobileE164(draft.phone) : null;
  const parsed = UpdateUserProfileRequestSchema.safeParse({
    name: trimmedName,
    phone: normalizedPhone,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid profile details.' };
  }

  return {
    ok: true,
    payload: {
      name: parsed.data.name ?? trimmedName,
      phone: parsed.data.phone ?? null,
    },
  };
}
