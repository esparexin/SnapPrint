'use client';

import React, { MutableRefObject, useMemo, useRef, useState } from 'react';
import {
  generateAutoSlug,
  validateOptionalIndianMobile,
  validateSlugSanity,
} from '@snapprint/domain';
import { type FieldErrorMap, focusFirstInvalidField } from '../../src/form-validation';
import {
  buildShopDetailsBaseline,
  extractShopDetailsApiError,
  isShopDetailsDirty,
  SHOP_DETAILS_DEFAULT_PAYLOAD,
  SHOP_DETAILS_FIELD_ORDER,
  type ShopDetailsFieldKey,
  validateShopDetailsDraft,
} from '../../src/shop-wizard-dirty-helpers';
import {
  createStudio,
  StudioOnboardingProfile,
  updateStudioProfile,
} from '../../src/studio-client';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { FormAlert } from './form';
import { ShopDetailsFormFields } from './shop-details-form-fields';
import { UnsavedChangesModal } from './unsaved-changes-modal';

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
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<ShopDetailsFieldKey>>({});
  const fieldRefs = {
    name: useRef<HTMLInputElement | null>(null),
    city: useRef<HTMLInputElement | null>(null),
    phone: useRef<HTMLInputElement | null>(null),
    tagline: useRef<HTMLInputElement | null>(null),
  };
  const slugSanity = slug ? validateSlugSanity(slug) : null;
  const hasUnsavedChanges = isShopDetailsDirty({ name, slug, tagline, city, phone }, initial);
  const clearField = (key: ShopDetailsFieldKey) =>
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const resetDraft = () => {
    setName(initial.name);
    setSlug(initial.slug);
    setIsSlugTouched(Boolean(initial.slug));
    setTagline(initial.tagline);
    setCity(initial.city);
    setPhone(initial.phone);
    setFieldErrors({});
    setError(null);
  };

  const persistDetails = async (advanceOnSave: boolean): Promise<boolean> => {
    setError(null);
    const check = validateShopDetailsDraft({
      name,
      slug,
      city,
      phone,
      tagline,
      slugSanity,
      studioId,
    });
    if (!check.payload) {
      setFieldErrors(check.fieldErrors);
      setError(check.formError);
      focusFirstInvalidField(SHOP_DETAILS_FIELD_ORDER, check.fieldErrors, fieldRefs);
      return false;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const saved = studioId
        ? await updateStudioProfile(studioId, check.payload)
        : await createStudio({ ...check.payload, ...SHOP_DETAILS_DEFAULT_PAYLOAD });
      if (advanceOnSave) onSuccess(saved);
      return true;
    } catch (err) {
      const mapped = extractShopDetailsApiError(err);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(SHOP_DETAILS_FIELD_ORDER, mapped.fieldErrors, fieldRefs);
      }
      setError(mapped.formError);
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
      noValidate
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
        fieldErrors={fieldErrors}
        fieldRefs={fieldRefs}
        onNameChange={(e) => {
          setName(e.target.value);
          clearField('name');
          if (!studioId) {
            setSlug(generateAutoSlug(e.target.value));
            clearField('slug');
          }
        }}
        onSlugChange={(e) => {
          if (studioId) return;
          setIsSlugTouched(true);
          setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
          clearField('slug');
        }}
        onAutoGenerateSlug={() => setSlug(generateAutoSlug(name))}
        onCityChange={(v) => (setCity(v), clearField('city'))}
        onPhoneChange={(v) => (setPhone(v), clearField('phone'))}
        onPhoneBlur={() =>
          setFieldErrors((p) => ({ ...p, phone: validateOptionalIndianMobile(phone) || undefined }))
        }
        onTaglineChange={(v) => (setTagline(v), clearField('tagline'))}
      />
      <FormAlert message={error} />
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
          disabled={loading}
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
