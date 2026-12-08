'use client';

import React, { useState } from 'react';
import {
  PaperSize,
  ShopCapabilitiesConfig,
  ShopCapabilitiesConfigSchema,
} from '@snapprint/contracts';
import {
  StudioApiError,
  StudioOnboardingProfile,
  updateStudioProfile,
} from '../../src/studio-client';
import { getNoticeBoxStyle, wizardBoxStyle } from './operator-portal-styles';

const SIZES: { id: PaperSize; label: string }[] = [
  { id: 'A4', label: 'A4 (Default)' },
  { id: 'A3', label: 'A3' },
  { id: 'A5', label: 'A5' },
  { id: 'A6', label: 'A6' },
  { id: 'legal', label: 'Legal' },
  { id: 'letter', label: 'Letter' },
  { id: '4x6', label: '4×6″' },
  { id: '5x7', label: '5×7″' },
];

interface ShopCapabilitiesStepProps {
  studioId: string;
  initialCapabilities?: ShopCapabilitiesConfig;
  onSuccess: (updatedStudio: StudioOnboardingProfile) => void;
  onBack: () => void;
}

export function ShopCapabilitiesStep({
  studioId,
  initialCapabilities,
  onSuccess,
  onBack,
}: ShopCapabilitiesStepProps) {
  const [supportsColor, setSupportsColor] = useState(initialCapabilities?.supportsColor ?? true);
  const [supportsBw, setSupportsBw] = useState(initialCapabilities?.supportsBlackAndWhite ?? true);
  const autoPrintEnabled = initialCapabilities?.isAutoPrintEnabled ?? true;
  const defaultLimit = ShopCapabilitiesConfigSchema.shape.autoPrintMaxPages.parse(undefined);
  const [autoPrintMaxPages, setAutoPrintMaxPages] = useState<string>(
    String(initialCapabilities?.autoPrintMaxPages ?? defaultLimit)
  );
  const [paperSizes, setPaperSizes] = useState<PaperSize[]>(
    initialCapabilities?.supportedPaperSizes && initialCapabilities.supportedPaperSizes.length > 0
      ? (initialCapabilities.supportedPaperSizes as PaperSize[])
      : ['A4']
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const togglePaperSize = (size: PaperSize) => {
    if (paperSizes.includes(size)) {
      if (paperSizes.length === 1) return; // Keep at least one
      setPaperSizes(paperSizes.filter((s) => s !== size));
    } else {
      setPaperSizes([...paperSizes, size]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!supportsColor && !supportsBw) {
      setError('You must support at least Color or Black & White printing.');
      return;
    }
    const parsedLimit = ShopCapabilitiesConfigSchema.shape.autoPrintMaxPages.safeParse(
      Number(autoPrintMaxPages)
    );
    if (!autoPrintMaxPages.trim() || !parsedLimit.success) {
      setError('Enter a valid whole-number page limit between 1 and 500.');
      return;
    }

    setLoading(true);
    try {
      const updated = await updateStudioProfile(studioId, {
        capabilities: {
          supportsColor,
          supportsBlackAndWhite: supportsBw,
          supportedPaperSizes: paperSizes,
          isAutoPrintEnabled: autoPrintEnabled,
          autoPrintMaxPages: parsedLimit.data,
        },
      });
      onSuccess(updated);
    } catch (err) {
      setError(err instanceof StudioApiError ? err.message : 'Failed to update capabilities.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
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
            <span>Black & White (B/W Xerox)</span>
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
          {SIZES.map((size) => (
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

      <div style={wizardBoxStyle}>
        <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 0.25rem' }}>
          Direct Auto-Print Page Threshold
        </h3>
        <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: '0 0 0.75rem' }}>
          Print jobs with page counts within this limit can proceed straight to fulfillment. Larger
          jobs require operator confirmation at the counter to prevent accidental queue hogging.
        </p>

        <div
          style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem 1rem' }}
        >
          <label htmlFor="auto-print-threshold" style={{ fontWeight: 500, fontSize: '0.875rem' }}>
            Maximum Direct Pages:
          </label>
          <input
            id="auto-print-threshold"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            step={1}
            required
            value={autoPrintMaxPages}
            onChange={(e) => setAutoPrintMaxPages(e.target.value)}
            style={{
              padding: '0.375rem 0.75rem',
              borderRadius: '0.375rem',
              border: '1px solid #cbd5e1',
              fontSize: '1rem',
              maxWidth: '160px',
            }}
          />
        </div>
      </div>

      {error && (
        <div role="alert" style={getNoticeBoxStyle('error')}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem' }}>
        <button
          type="button"
          onClick={onBack}
          style={{
            padding: '0.5rem 1rem',
            background: '#e5e7eb',
            border: 'none',
            borderRadius: '0.375rem',
            cursor: 'pointer',
          }}
        >
          ← Back
        </button>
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
          {loading ? 'Saving...' : 'Save Capabilities & Next →'}
        </button>
      </div>
    </form>
  );
}
