'use client';

import React from 'react';
import { SubscriptionPlanDefinition, SubscriptionPlanId } from '@snapprint/contracts';

export interface PlanTierOption {
  id: SubscriptionPlanId;
  name: string;
  duration: string;
  price: string;
  perMonth: string;
  description?: string;
  popular?: boolean;
}

export function mapCatalogPlansToTierOptions(
  plans: SubscriptionPlanDefinition[]
): PlanTierOption[] {
  const paidPlans = plans
    .filter((p) => p.isActive && p.category === 'paid')
    .sort((a, b) => a.durationDays - b.durationDays);
  const longestId = paidPlans.length > 1 ? paidPlans[paidPlans.length - 1]?.id : undefined;

  return paidPlans.map((plan) => {
    const approxMonths = Math.max(1, plan.durationDays / 30);
    const perMonth = Math.round(plan.priceRupees / approxMonths);
    return {
      id: plan.id,
      name: plan.name,
      duration: `${plan.durationDays} Days`,
      price: `₹${plan.priceRupees.toLocaleString('en-IN')}`,
      perMonth: `₹${perMonth.toLocaleString('en-IN')}/mo`,
      description: plan.description,
      popular: plan.id === longestId || plan.id === 'yearly',
    };
  });
}

export function StudioSubscriptionTiers({
  plans,
  loadingPlan,
  onSelectPlan,
}: {
  plans: SubscriptionPlanDefinition[];
  loadingPlan: SubscriptionPlanId | null;
  onSelectPlan: (plan: SubscriptionPlanId) => void;
}) {
  const tiers = mapCatalogPlansToTierOptions(plans);
  if (tiers.length === 0) {
    return (
      <div
        style={{
          marginTop: '0.75rem',
          padding: '1rem',
          borderRadius: '0.5rem',
          border: '1px solid #e2e8f0',
          color: '#64748b',
          fontSize: '0.8125rem',
          textAlign: 'center',
        }}
      >
        No paid subscription plans are currently active. Contact platform support.
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '0.75rem',
        marginTop: '0.75rem',
      }}
    >
      {tiers.map((tier) => (
        <div
          key={tier.id}
          style={{
            position: 'relative',
            backgroundColor: tier.popular ? '#f0fdf4' : '#ffffff',
            border: `1.5px solid ${tier.popular ? '#16a34a' : '#e2e8f0'}`,
            borderRadius: '0.5rem',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          {tier.popular && (
            <span
              style={{
                position: 'absolute',
                top: '-10px',
                right: '12px',
                backgroundColor: '#16a34a',
                color: '#fff',
                fontSize: '0.65rem',
                fontWeight: 700,
                padding: '0.1rem 0.4rem',
                borderRadius: '9999px',
              }}
            >
              BEST VALUE
            </span>
          )}
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>{tier.name}</div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.1rem' }}>
              {tier.duration} access
            </div>
            <div
              style={{
                fontSize: '1.4rem',
                fontWeight: 800,
                color: '#0f172a',
                margin: '0.5rem 0 0.1rem',
              }}
            >
              {tier.price}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#166534', fontWeight: 600 }}>
              {tier.perMonth}
            </div>
          </div>
          <button
            type="button"
            disabled={loadingPlan !== null}
            onClick={() => onSelectPlan(tier.id)}
            style={{
              marginTop: '0.75rem',
              padding: '0.5rem',
              minHeight: '44px',
              backgroundColor: tier.popular ? '#16a34a' : '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '0.375rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: loadingPlan !== null ? 'not-allowed' : 'pointer',
              opacity: loadingPlan !== null ? 0.7 : 1,
            }}
          >
            {loadingPlan === tier.id ? 'Processing...' : `Select ${tier.name}`}
          </button>
        </div>
      ))}
    </div>
  );
}
