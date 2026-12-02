'use client';

import { useEffect, useState } from 'react';
import { SubscriptionPlanDefinition, SubscriptionPlanId } from '@snapprint/contracts';
import { overridePlatformStudioSubscription } from '../../src/platform-admin-client';
import { listPlatformSubscriptionPlans } from '../../src/platform-plans-client';

export function useAdminSubscriptionOverride(studioId: string, onSuccess: () => void) {
  const [plans, setPlans] = useState<SubscriptionPlanDefinition[]>([]);
  const [plan, setPlan] = useState<SubscriptionPlanId>('quarterly');
  const [durationDays, setDurationDays] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listPlatformSubscriptionPlans()
      .then((res) => {
        if (!active || res.plans.length === 0) return;
        setPlans(res.plans);
        setPlan((prev) => (res.plans.some((p) => p.id === prev) ? prev : res.plans[0]!.id));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
