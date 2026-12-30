'use client';

import React from 'react';
import { StudioSubscriptionRecord, SubscriptionPlanDefinition } from '@snapprint/contracts';
import { formatSubscriptionDaysRemaining, resolveSubscriptionPlanLabel } from '@snapprint/domain';

interface StatusCardProps {
  subscription: StudioSubscriptionRecord | null;
  plans?: SubscriptionPlanDefinition[];
  freePlan?: SubscriptionPlanDefinition;
  activatingTrial: boolean;
  onActivateTrial: () => void;
}

export function StudioSubscriptionStatusCard({
  subscription,
  plans,
  freePlan,
  activatingTrial,
  onActivateTrial,
}: StatusCardProps) {
  const isTrial = subscription?.plan === 'free';
  const isActive = subscription?.status === 'active';
  const canActivateTrial = !subscription && Boolean(freePlan && freePlan.isActive);

  return (
    <div
      style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '0.5rem',
        padding: '1rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>CURRENT PLAN</div>
          <div
            style={{
              fontSize: '1.125rem',
              fontWeight: 700,
              color: '#0f172a',
              marginTop: '0.125rem',
            }}
          >
            {resolveSubscriptionPlanLabel(subscription?.plan, plans)}
            {isTrial && ' (Free Trial)'}
          </div>
        </div>
        <span className={isActive ? 'sp-badge sp-badge--success' : 'sp-badge sp-badge--danger'}>
          {isActive ? 'Active' : 'Expired'}
        </span>
      </div>

      <div style={{ fontSize: '0.8125rem', color: '#475569', marginTop: '0.5rem' }}>
        {subscription?.expiresAt
          ? `${formatSubscriptionDaysRemaining(subscription.expiresAt, isActive)} · Expires ${new Date(
              subscription.expiresAt
            ).toLocaleDateString()}`
          : canActivateTrial
            ? 'No active subscription. Choose a plan below or activate your free trial.'
            : 'No active subscription. Choose a plan below to subscribe.'}
      </div>

      {canActivateTrial && freePlan && (
        <button
          type="button"
          onClick={onActivateTrial}
          disabled={activatingTrial}
          style={{
            marginTop: '0.75rem',
            width: '100%',
            minHeight: '44px',
            backgroundColor: '#0284c7',
            color: '#ffffff',
            fontWeight: 600,
            fontSize: '0.875rem',
            borderRadius: '0.375rem',
            border: 'none',
            cursor: activatingTrial ? 'not-allowed' : 'pointer',
          }}
        >
          {activatingTrial ? 'Activating...' : `Activate ${freePlan.durationDays}-Day Free Trial`}
        </button>
      )}
    </div>
  );
}
