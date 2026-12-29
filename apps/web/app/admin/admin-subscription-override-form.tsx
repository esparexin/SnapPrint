'use client';

import React from 'react';
import { FormAlert, NumericInputField, SelectField, TextareaField } from '../components/form';
import { adminLayoutStyles } from './admin-layout-styles';
import { formatPlanLabel } from './admin-subscription-helpers';
import { useAdminSubscriptionOverride } from './use-admin-subscription-override';

export interface AdminSubscriptionOverrideFormProps {
  studioId: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function AdminSubscriptionOverrideForm({
  studioId,
  onSuccess,
  onCancel,
}: AdminSubscriptionOverrideFormProps) {
  const {
    plans,
    plan,
    setPlan,
    selectedPlan,
    durationDays,
    setDurationDays,
    reason,
    setReason,
    fieldErrors,
    fieldRefs,
    submitting,
    error,
    handleSubmit,
  } = useAdminSubscriptionOverride(studioId, onSuccess);

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
    >
      <FormAlert message={error} />
      <SelectField
        id="override-target-plan"
        label="Target Plan"
        value={plan}
        error={fieldErrors.plan}
        onChange={(e) => setPlan(e.target.value)}
      >
        {plans.length > 0 ? (
          plans.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.name} ({opt.durationDays} Days{opt.isActive ? '' : ' - Inactive'})
            </option>
          ))
        ) : (
          <option value={plan}>{formatPlanLabel(plan)}</option>
        )}
      </SelectField>
      <NumericInputField
        id="override-custom-days"
        label="Custom Duration (Days)"
        optional
        min={1}
        max={3650}
        placeholder={
          selectedPlan
            ? `Default: ${selectedPlan.durationDays} days`
            : 'Leave empty for catalog duration'
        }
        value={durationDays}
        error={fieldErrors.durationDays}
        inputRef={fieldRefs.durationDays}
        onChange={(val) => setDurationDays(String(val))}
      />
      <TextareaField
        id="override-audit-reason"
        label="Audit Reason"
        required
        rows={2}
        maxLength={500}
        placeholder="e.g., VIP onboarding partner, promotional grant, SLA compensation"
        value={reason}
        error={fieldErrors.reason}
        inputRef={fieldRefs.reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <div style={adminLayoutStyles.modalActions}>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="admin-btn admin-btn--secondary"
        >
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="admin-btn admin-btn--primary">
          {submitting ? 'Applying...' : 'Apply Subscription'}
        </button>
      </div>
    </form>
  );
}
