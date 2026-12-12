'use client';

import { useState } from 'react';
import { SubscriptionPlanId } from '@snapprint/contracts';
import { overridePlatformStudioSubscription } from '../../src/platform-admin-client';
import { useAdminPlanCatalog } from './use-admin-plan-catalog';

export function useAdminSubscriptionOverride(studioId: string, onSuccess: () => void) {
  const plans = useAdminPlanCatalog().data?.plans ?? [];
  const [preferredPlan, setPlan] = useState<SubscriptionPlanId>('quarterly');
  const [durationDays, setDurationDays] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = plans.some((candidate) => candidate.id === preferredPlan)
    ? preferredPlan
    : (plans[0]?.id ?? preferredPlan);

  const selectedPlan = plans.find((p) => p.id === plan);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return setError('Audit reason (min 3 chars) is required.');
    const days = durationDays.trim() ? parseInt(durationDays.trim(), 10) : undefined;
    if (days !== undefined && (isNaN(days) || days <= 0 || days > 3650)) {
      return setError('Duration must be between 1 and 3650 days.');
    }
    setSubmitting(true);
    setError(null);
    try {
      await overridePlatformStudioSubscription(studioId, {
        plan,
        durationDays: days,
        reason: reason.trim(),
      });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to override subscription');
    } finally {
      setSubmitting(false);
    }
  };

  return {
    plans,
    plan,
    setPlan,
    selectedPlan,
    durationDays,
    setDurationDays,
    reason,
    setReason,
    submitting,
    error,
    handleSubmit,
  };
}
