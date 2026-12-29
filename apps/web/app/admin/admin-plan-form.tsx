'use client';

import React, { MutableRefObject } from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';
import { CheckboxField, FormAlert, NumericInputField, TextInputField } from '../components/form';
import { UnsavedChangesModal } from '../components/unsaved-changes-modal';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminPlanSelectRow } from './admin-plan-select-row';
import { useAdminPlanForm } from './use-admin-plan-form';

export function AdminPlanForm({
  plan,
  navGuardRef,
  onClose,
  onSaved,
}: {
  plan: SubscriptionPlanDefinition | null;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const form = useAdminPlanForm({ plan, onSaved });
  const guard = useUnsavedChangesGuard({
    isDirty: form.hasUnsavedChanges,
    onDiscard: form.resetDraft,
    saveTrigger: form.persistPlan,
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);

  return (
    <form
      onSubmit={form.handleSubmit}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
    >
      <FormAlert message={form.error} />
      {!form.isEditing && (
        <TextInputField
          id="admin-plan-id"
          label="Plan Identifier (ID)"
          required
          maxLength={64}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="e.g. starter_32"
          value={form.id}
          error={form.fieldErrors.id}
          inputRef={form.fieldRefs.id}
          onChange={(e) => form.setId(e.target.value)}
        />
      )}
      <TextInputField
        id="admin-plan-name"
        label="Plan Name"
        required
        maxLength={100}
        enterKeyHint="next"
        placeholder="e.g. 32-Day Free Trial"
        value={form.name}
        error={form.fieldErrors.name}
        inputRef={form.fieldRefs.name}
        onChange={(e) => form.setName(e.target.value)}
      />
      <div className="sp-form-grid-2">
        <NumericInputField
          id="admin-plan-days"
          label="Duration (Days)"
          min={1}
          max={3650}
          required
          value={form.durationDays}
          error={form.fieldErrors.durationDays}
          inputRef={form.fieldRefs.durationDays}
          onChange={(val) => form.setDurationDays(String(val))}
        />
        <NumericInputField
          id="admin-plan-price"
          label="Price (₹)"
          min={0}
          max={1000000}
          required
          value={form.priceRupees}
          error={form.fieldErrors.priceRupees}
          inputRef={form.fieldRefs.priceRupees}
          onChange={(val) => form.setPriceRupees(String(val))}
        />
      </div>
      <AdminPlanSelectRow
        category={form.category}
        intervalMonths={form.intervalMonths}
        onCategoryChange={form.setCategory}
        onIntervalChange={form.setIntervalMonths}
      />
      <CheckboxField
        id="admin-plan-active"
        checked={form.isActive}
        onChange={(e) => form.setIsActive(e.target.checked)}
        label="Active & Visible to Studio Operators"
        labelStyle={{ fontSize: '0.8125rem', color: '#334155' }}
      />
      <div style={adminLayoutStyles.modalActions}>
        <button type="button" onClick={onClose} className="admin-btn admin-btn--secondary">
          Cancel
        </button>
        <button type="submit" disabled={form.loading} className="admin-btn admin-btn--primary">
          {form.loading ? 'Saving...' : form.isEditing ? 'Update Plan' : 'Create Plan'}
        </button>
      </div>
      <UnsavedChangesModal {...guard.modalProps} isNested />
    </form>
  );
}
