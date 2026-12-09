'use client';

import React, { useRef } from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';
import { ModalSheetShell } from '../components/modal-sheet-shell';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { AdminPlanForm } from './admin-plan-form';

export interface AdminPlanModalProps {
  plan: SubscriptionPlanDefinition | null;
  inShell?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function AdminPlanModal({ plan, inShell = false, onClose, onSaved }: AdminPlanModalProps) {
  const isEditing = Boolean(plan);
  const guardRef = useRef<NavGuardFn | null>(null);
  const guardedClose = () => (guardRef.current ? guardRef.current(onClose) : onClose());

  return (
    <ModalSheetShell
      isOpen
      inShell={inShell}
      onClose={guardedClose}
      titleId="admin-plan-modal-title"
      title={isEditing ? `Edit Plan: ${plan!.name}` : 'Add New Subscription Plan'}
      maxWidth="480px"
    >
      <div style={{ padding: '1rem 1.25rem 1.25rem' }}>
        <AdminPlanForm
          plan={plan}
          navGuardRef={guardRef}
          onClose={guardedClose}
          onSaved={onSaved}
        />
      </div>
    </ModalSheetShell>
  );
}
