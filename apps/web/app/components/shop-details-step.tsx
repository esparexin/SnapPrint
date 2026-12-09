'use client';

import React, { MutableRefObject, useMemo, useState } from 'react';
import { PaperSize } from '@snapprint/contracts';
import { generateAutoSlug, validateSlugSanity } from '@snapprint/domain';
import { validateOptionalIndianMobile } from '../../src/mobile-validator';
import { buildShopDetailsBaseline, isShopDetailsDirty } from '../../src/shop-wizard-dirty-helpers';
import {
  createStudio,
  StudioApiError,
  StudioOnboardingProfile,
  updateStudioProfile,
} from '../../src/studio-client';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { ShopDetailsFormFields } from './shop-details-form-fields';
import { UnsavedChangesModal } from './unsaved-changes-modal';

const DEFAULT_SHOP_PAYLOAD = {
  capabilities: {
    autoPrintMaxPages: 30,
    isAutoPrintEnabled: true,
    supportsColor: true,
    supportsBlackAndWhite: true,
    supportedPaperSizes: ['A4'] as PaperSize[],
  },
  payment: { enableCounterPayment: true, enableOnlinePayment: false, isRazorpayConfirmed: false },
};

interface ShopDetailsStepProps {
  studioId?: string;
  initialValues?: { name?: string; slug?: string; tagline?: string; city?: string; phone?: string };
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onSuccess: (studio: StudioOnboardingProfile) => void;
  onCancel?: () => void;
}

export function ShopDetailsStep({
  studioId,
  initialValues,
  inShell = false,
  navGuardRef,
  onSuccess,
  onCancel,
}: ShopDetailsStepProps) {
  const initial = useMemo(() => buildShopDetailsBaseline(initialValues), [initialValues]);
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [isSlugTouched, setIsSlugTouched] = useState(Boolean(initial.slug));
  const [tagline, setTagline] = useState(initial.tagline);
  const [city, setCity] = useState(initial.city);
  const [phone, setPhone] = useState(initial.phone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slugSanity = slug ? validateSlugSanity(slug) : null;
  const hasUnsavedChanges = isShopDetailsDirty({ name, slug, tagline, city, phone }, initial);

  const resetDraft = () => {
    setName(initial.name);
    setSlug(initial.slug);
    setIsSlugTouched(Boolean(initial.slug));
    setTagline(initial.tagline);
    setCity(initial.city);
    setPhone(initial.phone);
    setError(null);
  };

  const persistDetails = async (advanceOnSave: boolean): Promise<boolean> => {
    setError(null);
    if (name.trim().length < 2) return setError('Shop name must be at least 2 characters.'), false;
    if (!slugSanity?.valid)
      return (
        setError(
          slugSanity?.reason || 'Please provide a valid slug (lowercase, letters and numbers).'
        ),
        false
      );
    if (city.trim().length < 2) return setError('City is required to activate your shop.'), false;
    const phoneError = validateOptionalIndianMobile(phone);
    if (phoneError) return setError(phoneError), false;

    setLoading(true);
    try {
      const common = {
        name: name.trim(),
        slug: slug.trim(),
        tagline: tagline.trim() || undefined,
        contactPhone: phone.trim() || undefined,
        location: { city: city.trim() },
      };
      const saved = studioId
        ? await updateStudioProfile(studioId, common)
        : await createStudio({ ...common, ...DEFAULT_SHOP_PAYLOAD });
      if (advanceOnSave) onSuccess(saved);
      return true;
    } catch (err) {
      setError(err instanceof StudioApiError ? err.message : 'Failed to save shop details.');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const guard = useUnsavedChangesGuard({
    isDirty: hasUnsavedChanges,
    onDiscard: resetDraft,
    saveTrigger: () => persistDetails(false),
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);

  return (
    <form
      onSubmit={(e) => (e.preventDefault(), void persistDetails(true))}
      style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
    >
      <ShopDetailsFormFields
        name={name}
        slug={slug}
        city={city}
        phone={phone}
        tagline={tagline}
        isSlugTouched={isSlugTouched}
        slugSanity={slugSanity}
        onNameChange={(e) => (
          setName(e.target.value), !studioId && setSlug(generateAutoSlug(e.target.value))
        )}
        onSlugChange={(e) =>
          !studioId &&
          (setIsSlugTouched(true), setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')))
        }
        onAutoGenerateSlug={() => setSlug(generateAutoSlug(name))}
        onCityChange={setCity}
        onPhoneChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
        onTaglineChange={setTagline}
      />
      {error && (
        <div
          role="alert"
          style={{
            padding: '0.5rem',
            background: '#fee2e2',
            color: '#991b1b',
            borderRadius: '0.25rem',
            fontSize: '0.8125rem',
          }}
        >
          {error}
        </div>
      )}
      <div
        style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}
      >
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            style={{
              padding: '0.5rem 1rem',
              background: '#e5e7eb',
              border: 'none',
              borderRadius: '0.375rem',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={loading || (slug.length > 0 && !slugSanity?.valid)}
          style={{
            padding: '0.5rem 1.25rem',
            background: loading ? '#9ca3af' : '#0284c7',
            color: '#ffffff',
            border: 'none',
            borderRadius: '0.375rem',
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Saving...' : 'Save & Continue →'}
        </button>
      </div>
      <UnsavedChangesModal {...guard.modalProps} isNested={!inShell} />
    </form>
  );
}
