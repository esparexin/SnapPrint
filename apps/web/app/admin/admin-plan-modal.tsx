'use client';

import React, { useRef } from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';
import { useDialog } from '../hooks/use-dialog';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { AdminPlanForm } from './admin-plan-form';
import { adminTableStyles as styles } from './admin-table-styles';

export interface AdminPlanModalProps {
  plan: SubscriptionPlanDefinition | null;
  onClose: () => void;
  onSaved: () => void;
}

export function AdminPlanModal({ plan, onClose, onSaved }: AdminPlanModalProps) {
  const isEditing = Boolean(plan);
  const guardRef = useRef<NavGuardFn | null>(null);
  const guardedClose = () => (guardRef.current ? guardRef.current(onClose) : onClose());
  const { handleBackdropClick } = useDialog({ isOpen: true, onClose: guardedClose });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-plan-modal-title"
      style={styles.modalOverlay}
      onClick={handleBackdropClick}
    >
      <div
        style={{ ...styles.modalContent, maxWidth: '480px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="admin-plan-modal-title" style={styles.modalTitle}>
          {isEditing ? `Edit Plan: ${plan!.name}` : 'Add New Subscription Plan'}
        </h3>
        <AdminPlanForm
          plan={plan}
          navGuardRef={guardRef}
          onClose={guardedClose}
          onSaved={onSaved}
        />
      </div>
    </div>
  );
}
