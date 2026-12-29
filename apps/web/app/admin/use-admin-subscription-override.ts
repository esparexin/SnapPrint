'use client';

import { useRef, useState } from 'react';
import { SubscriptionPlanId } from '@snapprint/contracts';
import {
  extractFormApiError,
  type FieldErrorMap,
  focusFirstInvalidField,
} from '../../src/form-validation';
import { overridePlatformStudioSubscription } from '../../src/platform-admin-client';
import { useAdminPlanCatalog } from './use-admin-plan-catalog';

export type OverrideFieldKey = 'plan' | 'durationDays' | 'reason';
const FIELD_ORDER: readonly OverrideFieldKey[] = ['durationDays', 'reason'];

export function useAdminSubscriptionOverride(studioId: string, onSuccess: () => void) {
  const plans = useAdminPlanCatalog().data?.plans ?? [];
  const [preferredPlan, setPlan] = useState<SubscriptionPlanId>('quarterly');
  const [durationDays, setDurationDays] = useState('');
  const [reason, setReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<OverrideFieldKey>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const durationRef = useRef<HTMLInputElement | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);

  const plan = plans.some((c) => c.id === preferredPlan)
    ? preferredPlan
    : (plans[0]?.id ?? preferredPlan);
  const selectedPlan = plans.find((p) => p.id === plan);
  const clearField = (k: OverrideFieldKey) =>
    setFieldErrors((p) => (p[k] ? { ...p, [k]: undefined } : p));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors: FieldErrorMap<OverrideFieldKey> = {};
    const days = durationDays.trim() ? parseInt(durationDays.trim(), 10) : undefined;
    if (days !== undefined && (isNaN(days) || days <= 0 || days > 3650)) {
      nextErrors.durationDays = 'Duration must be between 1 and 3650 days.';
    }
    if (reason.trim().length < 3) nextErrors.reason = 'Audit reason (min 3 chars) is required.';
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      focusFirstInvalidField(FIELD_ORDER, nextErrors, {
        durationDays: durationRef,
        reason: reasonRef,
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await overridePlatformStudioSubscription(studioId, {
        plan,
        durationDays: days,
        reason: reason.trim(),
      });
      onSuccess();
    } catch (err) {
      const mapped = extractFormApiError<OverrideFieldKey>(err, 'Failed to override subscription', {
        fieldMap: { plan: 'plan', durationDays: 'durationDays', reason: 'reason' },
      });
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(FIELD_ORDER, mapped.fieldErrors, {
          durationDays: durationRef,
          reason: reasonRef,
        });
      }
      setError(mapped.formError);
    } finally {
      setSubmitting(false);
    }
  };

  return {
    plans,
    plan,
    setPlan: (p: SubscriptionPlanId) => (setPlan(p), clearField('plan')),
    selectedPlan,
    durationDays,
    setDurationDays: (v: string) => (setDurationDays(v), clearField('durationDays')),
    reason,
    setReason: (v: string) => (setReason(v), clearField('reason')),
    fieldErrors,
    fieldRefs: { durationDays: durationRef, reason: reasonRef },
    submitting,
    error,
    handleSubmit,
  };
}
