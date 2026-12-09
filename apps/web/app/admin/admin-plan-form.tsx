'use client';

import React, { MutableRefObject } from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';
import { ControlledNumericInput } from '../components/controlled-numeric-input';
import { UnsavedChangesModal } from '../components/unsaved-changes-modal';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminPlanSelectRow } from './admin-plan-select-row';
import { adminTableStyles as styles } from './admin-table-styles';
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
      style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
    >
      {form.error && (
        <div role="alert" style={adminLayoutStyles.errorBanner}>
          {form.error}
        </div>
      )}
      {!form.isEditing && (
        <div>
          <label htmlFor="admin-plan-id" style={styles.formLabel}>
            Plan Identifier (ID)
          </label>
          <input
            id="admin-plan-id"
            required
            placeholder="e.g. starter_32"
            value={form.id}
            onChange={(e) => form.setId(e.target.value)}
            style={styles.formControl}
          />
        </div>
      )}
      <div>
        <label htmlFor="admin-plan-name" style={styles.formLabel}>
          Plan Name
        </label>
        <input
          id="admin-plan-name"
          required
          placeholder="e.g. 32-Day Free Trial"
          value={form.name}
          onChange={(e) => form.setName(e.target.value)}
          style={styles.formControl}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
        <div>
          <label htmlFor="admin-plan-days" style={styles.formLabel}>
            Duration (Days)
          </label>
          <ControlledNumericInput
            id="admin-plan-days"
            min={1}
            max={3650}
            required
            value={form.durationDays}
            onChange={(val) => form.setDurationDays(String(val))}
            style={styles.formControl}
          />
        </div>
        <div>
          <label htmlFor="admin-plan-price" style={styles.formLabel}>
            Price (₹)
          </label>
          <ControlledNumericInput
            id="admin-plan-price"
            min={0}
            required
            value={form.priceRupees}
            onChange={(val) => form.setPriceRupees(String(val))}
            style={styles.formControl}
          />
        </div>
      </div>
      <AdminPlanSelectRow
        category={form.category}
        intervalMonths={form.intervalMonths}
        onCategoryChange={form.setCategory}
        onIntervalChange={form.setIntervalMonths}
      />
      <label
        htmlFor="admin-plan-active"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          cursor: 'pointer',
          fontSize: '0.8125rem',
          color: '#334155',
        }}
      >
        <input
          id="admin-plan-active"
          type="checkbox"
          checked={form.isActive}
          onChange={(e) => form.setIsActive(e.target.checked)}
        />
        <span>Active &amp; Visible to Studio Operators</span>
      </label>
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
