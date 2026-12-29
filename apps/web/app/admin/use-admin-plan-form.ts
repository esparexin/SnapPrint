'use client';

import { useMemo, useState } from 'react';
import {
  CreateSubscriptionPlanRequestSchema,
  SubscriptionPlanDefinition,
  UpdateSubscriptionPlanRequestSchema,
} from '@snapprint/contracts';
import {
  createPlatformSubscriptionPlan,
  updatePlatformSubscriptionPlan,
} from '../../src/platform-plans-client';

export function useAdminPlanForm({
  plan,
  onSaved,
}: {
  plan: SubscriptionPlanDefinition | null;
  onSaved: () => void;
}) {
  const isEditing = Boolean(plan);
  const initial = useMemo(
    () => ({
      id: plan?.id || '',
      name: plan?.name || '',
      durationDays: plan?.durationDays ? String(plan.durationDays) : '30',
      priceRupees: plan ? String(plan.priceRupees) : '0',
      category: (plan?.category || 'paid') as 'free' | 'paid',
      intervalMonths: plan?.intervalMonths ? String(plan.intervalMonths) : '1',
      isActive: plan ? plan.isActive : true,
    }),
    [plan]
  );

  const [id, setId] = useState(initial.id);
  const [name, setName] = useState(initial.name);
  const [durationDays, setDurationDays] = useState(initial.durationDays);
  const [priceRupees, setPriceRupees] = useState(initial.priceRupees);
  const [category, setCategory] = useState<'free' | 'paid'>(initial.category);
  const [intervalMonths, setIntervalMonths] = useState(initial.intervalMonths);
  const [isActive, setIsActive] = useState(initial.isActive);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasUnsavedChanges =
    id !== initial.id ||
    name !== initial.name ||
    durationDays !== initial.durationDays ||
    priceRupees !== initial.priceRupees ||
    category !== initial.category ||
    intervalMonths !== initial.intervalMonths ||
    isActive !== initial.isActive;

  const resetDraft = () => {
    setId(initial.id);
    setName(initial.name);
    setDurationDays(initial.durationDays);
    setPriceRupees(initial.priceRupees);
    setCategory(initial.category);
    setIntervalMonths(initial.intervalMonths);
    setIsActive(initial.isActive);
    setError(null);
  };

  const persistPlan = async (): Promise<boolean> => {
    const days = parseInt(durationDays, 10);
    const price = parseInt(priceRupees, 10);
    if (!name.trim()) return setError('Plan name is required.'), false;
    if (isNaN(days) || days <= 0 || days > 3650)
      return setError('Duration must be between 1 and 3650 days.'), false;
    if (isNaN(price) || price < 0 || price > 1000000)
      return setError('Price must be between ₹0 and ₹10,00,000.'), false;
    if (!isEditing && !id.trim()) return setError('Plan identifier is required.'), false;

    const payload = {
      name: name.trim(),
      durationDays: days,
      priceRupees: price,
      category,
      intervalMonths: intervalMonths ? parseInt(intervalMonths, 10) : undefined,
      isActive,
    };
    const check = isEditing
      ? UpdateSubscriptionPlanRequestSchema.safeParse(payload)
      : CreateSubscriptionPlanRequestSchema.safeParse({
          ...payload,
          id: id.trim().toLowerCase(),
        });
    if (!check.success) {
      return setError(check.error.issues[0]?.message || 'Invalid plan details.'), false;
    }

    setLoading(true);
    setError(null);
    try {
      if (isEditing) await updatePlatformSubscriptionPlan(plan!.id, payload);
      else await createPlatformSubscriptionPlan({ ...payload, id: id.trim().toLowerCase() });
      onSaved();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save plan');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void persistPlan();
  };

  return {
    isEditing,
    id,
    setId,
    name,
    setName,
    durationDays,
    setDurationDays,
    priceRupees,
    setPriceRupees,
    category,
    setCategory,
    intervalMonths,
    setIntervalMonths,
    isActive,
    setIsActive,
    loading,
    error,
    hasUnsavedChanges,
    resetDraft,
    persistPlan,
    handleSubmit,
  };
}
