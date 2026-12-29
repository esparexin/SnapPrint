'use client';

import React, { useRef, useState } from 'react';
import {
  canActivateShop,
  formatAcceptedPaymentModeSummary,
  resolveEffectiveOrderPrintLimit,
} from '@snapprint/domain';
import { focusFirstInvalidField } from '../../src/form-validation';
import { activateStudio, StudioApiError, StudioOnboardingProfile } from '../../src/studio-client';
import { CheckboxField, FormAlert } from './form';

interface ShopActivationStepProps {
  studio: StudioOnboardingProfile;
  onActivated: (result: { studioId: string; status: string; publicUrl: string }) => void;
  onBack: () => void;
}

export function ShopActivationStep({ studio, onActivated, onBack }: ShopActivationStepProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [activating, setActivating] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<HTMLInputElement | null>(null);

  const readiness = canActivateShop({
    name: studio.name,
    slug: studio.slug,
    city: studio.location?.city,
  });

  const handleActivate = async () => {
    setError(null);
    if (!confirmed) {
      const msg = 'Please confirm operational readiness before activating your shop.';
      setConfirmError(msg);
      focusFirstInvalidField(['confirm'], { confirm: msg }, { confirm: confirmRef });
      return;
    }
    setConfirmError(null);
    setActivating(true);
    try {
      const res = await activateStudio(studio.id, { confirmReady: true });
      onActivated(res);
    } catch (err) {
      setError(err instanceof StudioApiError ? err.message : 'Failed to activate studio.');
    } finally {
      setActivating(false);
    }
  };

  const autoPrintLimit = resolveEffectiveOrderPrintLimit(studio.capabilities);
  const limitText = autoPrintLimit !== undefined ? `Up to ${autoPrintLimit} sheets` : 'No limit';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        style={{
          background: '#f8fafc',
          padding: '1rem',
          borderRadius: '0.5rem',
          border: '1px solid #e2e8f0',
        }}
      >
        <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: '0 0 0.75rem' }}>
          Onboarding Review & Summary
        </h3>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.75rem',
            fontSize: '0.875rem',
          }}
        >
          <div>
            <strong style={{ color: '#475569' }}>Shop Name:</strong>
            <p style={{ margin: '0.125rem 0 0', fontWeight: 600 }}>{studio.name}</p>
          </div>
          <div>
            <strong style={{ color: '#475569' }}>Customer Link:</strong>
            <p style={{ margin: '0.125rem 0 0', fontWeight: 600, color: '#0284c7' }}>
              /s/{studio.slug}
            </p>
          </div>
          <div>
            <strong style={{ color: '#475569' }}>Location:</strong>
            <p style={{ margin: '0.125rem 0 0' }}>{studio.location?.city || 'Not specified'}</p>
          </div>
          <div>
            <strong style={{ color: '#475569' }}>Prints Allowed:</strong>
            <p style={{ margin: '0.125rem 0 0' }}>{limitText}</p>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <strong style={{ color: '#475569' }}>Active Payment Options:</strong>
            <p style={{ margin: '0.125rem 0 0' }}>{formatAcceptedPaymentModeSummary(studio)}</p>
          </div>
        </div>
      </div>

      {!readiness.canActivate ? (
        <FormAlert variant="error">
          <strong style={{ display: 'block', marginBottom: '0.25rem' }}>
            Shop is not ready for activation:
          </strong>
          <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
            {readiness.errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </FormAlert>
      ) : (
        <CheckboxField
          id="shop-activation-confirm"
          alignTop
          checked={confirmed}
          inputRef={confirmRef}
          error={confirmError}
          onChange={(e) => {
            setConfirmed(e.target.checked);
            if (confirmError) setConfirmError(null);
          }}
          rowStyle={{ background: '#f0fdf4' }}
          labelStyle={{ fontSize: '0.875rem', color: '#166534', fontWeight: 500 }}
          label="I confirm my printing counter is operational, my hardware is ready, and I agree to process incoming print jobs."
        />
      )}

      <FormAlert message={error} />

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
            minHeight: '44px',
          }}
        >
          ← Back
        </button>
        <button
          type="button"
          onClick={handleActivate}
          disabled={activating || !readiness.canActivate}
          style={{
            padding: '0.5rem 1.5rem',
            background: activating || !readiness.canActivate ? '#9ca3af' : '#16a34a',
            color: '#ffffff',
            border: 'none',
            borderRadius: '0.375rem',
            fontWeight: 700,
            cursor: activating || !readiness.canActivate ? 'not-allowed' : 'pointer',
            minHeight: '44px',
          }}
        >
          {activating ? 'Activating Shop...' : 'Activate Shop & Go Live'}
        </button>
      </div>
    </div>
  );
}
