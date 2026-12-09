'use client';

import React, { MutableRefObject, useMemo, useState } from 'react';
import { PaperSize, ShopCapabilitiesConfig } from '@snapprint/contracts';
import {
  buildShopCapabilitiesBaseline,
  isShopCapabilitiesDirty,
  WIZARD_PAPER_SIZES,
} from '../../src/shop-wizard-dirty-helpers';
import {
  StudioApiError,
  StudioOnboardingProfile,
  updateStudioProfile,
} from '../../src/studio-client';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import {
  getNoticeBoxStyle,
  wizardBackBtnStyle,
  wizardBoxStyle,
  wizardNextBtnStyle,
} from './operator-portal-styles';
import {
  DEFAULT_PRINTS_ALLOWED,
  PrintsAllowedField,
  validatePrintsAllowedInput,
} from './prints-allowed-field';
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
    setError(null);
  };

  const togglePaperSize = (size: PaperSize) => {
    if (paperSizes.includes(size)) {
      if (paperSizes.length > 1) setPaperSizes(paperSizes.filter((s) => s !== size));
    } else setPaperSizes([...paperSizes, size]);
  };

  const persistCapabilities = async (advanceOnSave: boolean): Promise<boolean> => {
    setError(null);
    if (!supportsColor && !supportsBw)
      return setError('You must support at least Color or Black & White printing.'), false;
    const limitCheck = validatePrintsAllowedInput(limitEnabled, autoPrintMaxPages);
    if (!limitCheck.valid) return setError(limitCheck.error), false;

    setLoading(true);
    try {
      const updated = await updateStudioProfile(studioId, {
        capabilities: {
          supportsColor,
          supportsBlackAndWhite: supportsBw,
          supportedPaperSizes: paperSizes,
          isAutoPrintEnabled: limitEnabled,
          autoPrintMaxPages:
            limitCheck.limit ?? initialCapabilities?.autoPrintMaxPages ?? DEFAULT_PRINTS_ALLOWED,
        },
      });
      if (advanceOnSave) onSuccess(updated);
      return true;
    } catch (err) {
      setError(err instanceof StudioApiError ? err.message : 'Failed to update capabilities.');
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
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      <div>
        <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 0.5rem' }}>
          Print Types Supported
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem 1.5rem' }}>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={supportsBw}
              onChange={(e) => setSupportsBw(e.target.checked)}
            />
            <span>Black &amp; White (B/W Xerox)</span>
          </label>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={supportsColor}
              onChange={(e) => setSupportsColor(e.target.checked)}
            />
            <span>Color Printing</span>
          </label>
        </div>
      </div>
      <div>
        <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 0.25rem' }}>
          Supported Paper Sizes
        </h3>
        <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: '0 0 0.5rem' }}>
          A4 is enabled by default as the primary print standard. At least one paper size must
          remain selected.
        </p>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          {WIZARD_PAPER_SIZES.map((size) => (
            <label
              key={size.id}
              style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', cursor: 'pointer' }}
            >
              <input
                type="checkbox"
                checked={paperSizes.includes(size.id)}
                onChange={() => togglePaperSize(size.id)}
              />
              <span>{size.label}</span>
            </label>
          ))}
        </div>
      </div>
      <PrintsAllowedField
        enabled={limitEnabled}
        value={autoPrintMaxPages}
        onToggleEnabled={setLimitEnabled}
        onValueChange={setAutoPrintMaxPages}
        boxStyle={wizardBoxStyle}
      />
      {error && (
        <div role="alert" style={getNoticeBoxStyle('error')}>
          {error}
        </div>
      )}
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
