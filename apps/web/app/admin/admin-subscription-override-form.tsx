'use client';

import React from 'react';
import { ControlledNumericInput } from '../components/controlled-numeric-input';
import { adminLayoutStyles } from './admin-layout-styles';
import { formatPlanLabel } from './admin-subscription-helpers';
import { adminTableStyles } from './admin-table-styles';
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
    submitting,
    error,
    handleSubmit,
  } = useAdminSubscriptionOverride(studioId, onSuccess);

  return (
    <form
      onSubmit={handleSubmit}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
    >
      {error && (
        <div role="alert" style={adminLayoutStyles.errorBanner}>
          {error}
        </div>
      )}
      <div>
        <label htmlFor="override-target-plan" style={adminTableStyles.formLabel}>
          Target Plan
        </label>
        <select
          id="override-target-plan"
          value={plan}
          onChange={(e) => setPlan(e.target.value)}
          style={adminTableStyles.formControl}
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
        </select>
      </div>
      <div>
        <label htmlFor="override-custom-days" style={adminTableStyles.formLabel}>
          Custom Duration (Days){' '}
          <span style={{ color: '#94a3b8', fontWeight: 400 }}>(Optional)</span>
        </label>
        <ControlledNumericInput
          id="override-custom-days"
          min={1}
          max={3650}
          placeholder={
            selectedPlan
              ? `Default: ${selectedPlan.durationDays} days`
              : 'Leave empty for catalog duration'
          }
          value={durationDays}
          onChange={(val) => setDurationDays(String(val))}
          style={adminTableStyles.formControl}
        />
      </div>
      <div>
        <label htmlFor="override-audit-reason" style={adminTableStyles.formLabel}>
          Audit Reason <span style={{ color: '#dc2626' }}>*</span>
        </label>
        <textarea
          id="override-audit-reason"
          rows={2}
          required
          placeholder="e.g., VIP onboarding partner, promotional grant, SLA compensation"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          style={adminTableStyles.formTextarea}
        />
      </div>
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
