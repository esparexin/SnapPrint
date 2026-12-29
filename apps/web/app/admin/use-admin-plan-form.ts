'use client';

import { useMemo, useRef, useState } from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';
import {
  type AdminPlanFieldKey,
  buildInitialAdminPlanState,
  extractAdminPlanApiError,
  PLAN_FIELD_ORDER,
  validateAdminPlanDraft,
} from '../../src/admin-form-validation';
import { type FieldErrorMap, focusFirstInvalidField } from '../../src/form-validation';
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
  const initial = useMemo(() => buildInitialAdminPlanState(plan), [plan]);
  const [id, setId] = useState(initial.id);
  const [name, setName] = useState(initial.name);
  const [durationDays, setDurationDays] = useState(initial.durationDays);
  const [priceRupees, setPriceRupees] = useState(initial.priceRupees);
  const [category, setCategory] = useState<'free' | 'paid'>(initial.category);
  const [intervalMonths, setIntervalMonths] = useState(initial.intervalMonths);
  const [isActive, setIsActive] = useState(initial.isActive);
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<AdminPlanFieldKey>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldRefs = {
    id: useRef<HTMLInputElement | null>(null),
    name: useRef<HTMLInputElement | null>(null),
    durationDays: useRef<HTMLInputElement | null>(null),
    priceRupees: useRef<HTMLInputElement | null>(null),
  };

  const hasUnsavedChanges =
    id !== initial.id ||
    name !== initial.name ||
    durationDays !== initial.durationDays ||
    priceRupees !== initial.priceRupees ||
    category !== initial.category ||
    intervalMonths !== initial.intervalMonths ||
    isActive !== initial.isActive;

  const clearField = (k: AdminPlanFieldKey) =>
    setFieldErrors((p) => (p[k] ? { ...p, [k]: undefined } : p));

  const resetDraft = () => {
    setId(initial.id);
    setName(initial.name);
    setDurationDays(initial.durationDays);
    setPriceRupees(initial.priceRupees);
    setCategory(initial.category);
    setIntervalMonths(initial.intervalMonths);
    setIsActive(initial.isActive);
    setFieldErrors({});
    setError(null);
  };

  const persistPlan = async (): Promise<boolean> => {
    setError(null);
    const checked = validateAdminPlanDraft({
      isEditing,
      id,
      name,
      durationDays,
      priceRupees,
      category,
      intervalMonths,
      isActive,
    });
    if (!checked.ok) {
      setFieldErrors(checked.fieldErrors);
      setError(checked.formError);
      focusFirstInvalidField(PLAN_FIELD_ORDER, checked.fieldErrors, fieldRefs);
      return false;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      if (isEditing) await updatePlatformSubscriptionPlan(plan!.id, checked.payload);
      else await createPlatformSubscriptionPlan({ ...checked.payload, id: checked.createId });
      onSaved();
      return true;
    } catch (err) {
      const mapped = extractAdminPlanApiError(err);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(PLAN_FIELD_ORDER, mapped.fieldErrors, fieldRefs);
      }
      setError(mapped.formError);
      return false;
    } finally {
      setLoading(false);
    }
  };

  return {
    isEditing,
    id,
    name,
    durationDays,
    priceRupees,
    category,
    intervalMonths,
    isActive,
    fieldErrors,
    fieldRefs,
    loading,
    error,
    hasUnsavedChanges,
    resetDraft,
    persistPlan,
    setId: (v: string) => {
      setId(v);
      clearField('id');
    },
    setName: (v: string) => {
      setName(v);
      clearField('name');
    },
    setDurationDays: (v: string) => {
      setDurationDays(v);
      clearField('durationDays');
    },
    setPriceRupees: (v: string) => {
      setPriceRupees(v);
      clearField('priceRupees');
    },
    setCategory,
    setIntervalMonths,
    setIsActive,
    handleSubmit: (e: React.FormEvent) => {
      e.preventDefault();
      void persistPlan();
    },
  };
}
