'use client';

import React, { MutableRefObject, useMemo, useRef, useState } from 'react';
import { PaperSize, ShopCapabilitiesConfig } from '@snapprint/contracts';
import { type FieldErrorMap, focusFirstInvalidField } from '../../src/form-validation';
import {
  buildShopCapabilitiesBaseline,
  extractShopCapabilitiesApiError,
  isShopCapabilitiesDirty,
  SHOP_CAPABILITIES_FIELD_ORDER,
  WIZARD_PAPER_SIZES,
} from '../../src/shop-wizard-dirty-helpers';
import { StudioOnboardingProfile, updateStudioProfile } from '../../src/studio-client';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { CheckboxField, FieldErrorMessage, FormAlert } from './form';
import { wizardBackBtnStyle, wizardBoxStyle, wizardNextBtnStyle } from './operator-portal-styles';
import { PrintsAllowedField, validatePrintsAllowedInput } from './prints-allowed-field';
import { UnsavedChangesModal } from './unsaved-changes-modal';

interface ShopCapabilitiesStepProps {
  studioId: string;
  initialCapabilities?: ShopCapabilitiesConfig;
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onSuccess: (updatedStudio: StudioOnboardingProfile) => void;
  onBack: () => void;
}

export function ShopCapabilitiesStep({
  studioId,
  initialCapabilities,
  inShell = false,
  navGuardRef,
  onSuccess,
  onBack,
}: ShopCapabilitiesStepProps) {
  const initial = useMemo(
    () => buildShopCapabilitiesBaseline(initialCapabilities),
    [initialCapabilities]
  );
  const [supportsColor, setSupportsColor] = useState(initial.supportsColor);
  const [supportsBw, setSupportsBw] = useState(initial.supportsBw);
  const [limitEnabled, setLimitEnabled] = useState(initial.limitEnabled);
  const [autoPrintMaxPages, setAutoPrintMaxPages] = useState<string>(initial.autoPrintMaxPages);
  const [paperSizes, setPaperSizes] = useState<PaperSize[]>(initial.paperSizes);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<'printTypes' | 'autoPrintMaxPages'>>(
    {}
  );
  const fieldRefs = {
    printTypes: useRef<HTMLInputElement | null>(null),
    autoPrintMaxPages: useRef<HTMLInputElement | null>(null),
  };
  const hasUnsavedChanges = isShopCapabilitiesDirty(
    { supportsColor, supportsBw, limitEnabled, autoPrintMaxPages, paperSizes },
    initial
  );

  const resetDraft = () => {
    setSupportsColor(initial.supportsColor);
    setSupportsBw(initial.supportsBw);
    setLimitEnabled(initial.limitEnabled);
    setAutoPrintMaxPages(initial.autoPrintMaxPages);
    setPaperSizes(initial.paperSizes);
    setFieldErrors({});
    setError(null);
  };

  const togglePaperSize = (size: PaperSize) => {
    if (paperSizes.includes(size)) {
      if (paperSizes.length > 1) setPaperSizes(paperSizes.filter((s) => s !== size));
    } else setPaperSizes([...paperSizes, size]);
  };

  const persistCapabilities = async (advanceOnSave: boolean): Promise<boolean> => {
    setError(null);
    const nextErrors: FieldErrorMap<'printTypes' | 'autoPrintMaxPages'> = {};
    if (!supportsColor && !supportsBw) {
      nextErrors.printTypes = 'Select at least Color or Black & White printing.';
    }
    const limitCheck = validatePrintsAllowedInput(limitEnabled, autoPrintMaxPages);
    if (!limitCheck.valid) nextErrors.autoPrintMaxPages = limitCheck.error;
    if (Object.keys(nextErrors).length > 0 || !limitCheck.valid) {
      setFieldErrors(nextErrors);
      focusFirstInvalidField(SHOP_CAPABILITIES_FIELD_ORDER, nextErrors, fieldRefs);
      return false;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const updated = await updateStudioProfile(studioId, {
        capabilities: {
          supportsColor,
          supportsBlackAndWhite: supportsBw,
          supportedPaperSizes: paperSizes,
          isAutoPrintEnabled: limitEnabled,
          ...(limitCheck.limit !== undefined ? { autoPrintMaxPages: limitCheck.limit } : {}),
        },
      });
      if (advanceOnSave) onSuccess(updated);
      return true;
    } catch (err) {
      const mapped = extractShopCapabilitiesApiError(err);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(SHOP_CAPABILITIES_FIELD_ORDER, mapped.fieldErrors, fieldRefs);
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
    saveTrigger: () => persistCapabilities(false),
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);

  return (
    <form
      onSubmit={(e) => (e.preventDefault(), void persistCapabilities(true))}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      <div>
        <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 0.5rem' }}>
          Print Types Supported
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1.5rem' }}>
          <CheckboxField
            id="cap-supports-bw"
            label="Black & White (B/W Xerox)"
            checked={supportsBw}
            inputRef={fieldRefs.printTypes}
            onChange={(e) => (
              setSupportsBw(e.target.checked),
              setFieldErrors((p) => ({ ...p, printTypes: undefined }))
            )}
          />
          <CheckboxField
            id="cap-supports-color"
            label="Color Printing"
            checked={supportsColor}
            onChange={(e) => (
              setSupportsColor(e.target.checked),
              setFieldErrors((p) => ({ ...p, printTypes: undefined }))
            )}
          />
        </div>
        <FieldErrorMessage id="cap-print-types-error" error={fieldErrors.printTypes} />
      </div>
      <div>
        <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 0.25rem' }}>
          Supported Paper Sizes
        </h3>
        <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: '0 0 0.5rem' }}>
          A4 is enabled by default as the primary print standard. At least one paper size must
          remain selected.
        </p>
        <div style={{ display: 'flex', gap: '0.25rem 1.25rem', flexWrap: 'wrap' }}>
          {WIZARD_PAPER_SIZES.map((size) => (
            <CheckboxField
              key={size.id}
              id={`cap-size-${size.id}`}
              label={size.label}
              checked={paperSizes.includes(size.id)}
              onChange={() => togglePaperSize(size.id)}
            />
          ))}
        </div>
      </div>
      <PrintsAllowedField
        enabled={limitEnabled}
        value={autoPrintMaxPages}
        error={fieldErrors.autoPrintMaxPages}
        inputRef={fieldRefs.autoPrintMaxPages}
        onToggleEnabled={(v) => (
          setLimitEnabled(v), setFieldErrors((p) => ({ ...p, autoPrintMaxPages: undefined }))
        )}
        onValueChange={(v) => (
          setAutoPrintMaxPages(v), setFieldErrors((p) => ({ ...p, autoPrintMaxPages: undefined }))
        )}
        boxStyle={wizardBoxStyle}
      />
      <FormAlert message={error} />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem' }}>
        <button type="button" onClick={onBack} style={wizardBackBtnStyle}>
          ← Back
        </button>
        <button type="submit" disabled={loading} style={wizardNextBtnStyle(loading)}>
          {loading ? 'Saving...' : 'Save Capabilities & Next →'}
        </button>
      </div>
      <UnsavedChangesModal {...guard.modalProps} isNested={!inShell} />
    </form>
  );
}
