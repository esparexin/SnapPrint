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
      style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}
    >
      {form.error && (
        <div style={{ color: '#dc2626', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
          {form.error}
        </div>
      )}
      {!form.isEditing && (
        <div>
          <label style={styles.formLabel}>Plan Identifier (ID)</label>
          <input
            required
            placeholder="e.g. starter_32"
            value={form.id}
            onChange={(e) => form.setId(e.target.value)}
            style={styles.formControl}
          />
        </div>
      )}
      <div>
        <label style={styles.formLabel}>Plan Name</label>
        <input
          required
          placeholder="e.g. 32-Day Free Trial"
          value={form.name}
          onChange={(e) => form.setName(e.target.value)}
          style={styles.formControl}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
        <div>
          <label style={styles.formLabel}>Duration (Days)</label>
          <ControlledNumericInput
            min={1}
            max={3650}
            required
            value={form.durationDays}
            onChange={(val) => form.setDurationDays(String(val))}
            style={styles.formControl}
          />
        </div>
        <div>
          <label style={styles.formLabel}>Price (₹)</label>
          <ControlledNumericInput
            min={0}
            required
            value={form.priceRupees}
            onChange={(val) => form.setPriceRupees(String(val))}
            style={styles.formControl}
          />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
        <div>
          <label style={styles.formLabel}>Category</label>
          <select
            value={form.category}
            onChange={(e) => form.setCategory(e.target.value as 'free' | 'paid')}
            style={styles.formControl}
          >
            <option value="paid">Paid Plan</option>
            <option value="free">Free Plan</option>
          </select>
        </div>
        <div>
          <label style={styles.formLabel}>Interval</label>
          <select
            value={form.intervalMonths}
            onChange={(e) => form.setIntervalMonths(e.target.value)}
            style={styles.formControl}
          >
            <option value="1">1 Month</option>
            <option value="3">3 Months</option>
            <option value="6">6 Months</option>
            <option value="12">12 Months</option>
          </select>
        </div>
      </div>
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          cursor: 'pointer',
          fontSize: '0.85rem',
        }}
      >
        <input
          type="checkbox"
          checked={form.isActive}
          onChange={(e) => form.setIsActive(e.target.checked)}
        />
        <span>Active &amp; Visible to Studio Operators</span>
      </label>
      <div style={styles.modalActions}>
        <button type="button" onClick={onClose} style={styles.btnCancel}>
          Cancel
        </button>
        <button type="submit" disabled={form.loading} style={styles.btnPrimary}>
          {form.loading ? 'Saving...' : form.isEditing ? 'Update Plan' : 'Create Plan'}
        </button>
      </div>
      <UnsavedChangesModal {...guard.modalProps} isNested />
    </form>
  );
}
