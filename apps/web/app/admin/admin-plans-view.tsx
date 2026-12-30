'use client';

import React, { useState } from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';
import { FormAlert } from '../components/form';
import { deletePlatformSubscriptionPlan } from '../../src/platform-plans-client';
import { PlusIcon } from './admin-icons';
import { AdminPlanModal } from './admin-plan-modal';
import { AdminPlanRetireModal } from './admin-plan-retire-modal';
import { AdminPlansTableRow } from './admin-plans-table-row';
import { useAdminPlanCatalog } from './use-admin-plan-catalog';

const HEADERS = ['PLAN NAME', 'CATEGORY', 'DURATION', 'PRICE', 'STATUS'];

export function AdminPlansView() {
  const catalog = useAdminPlanCatalog();
  const [actionError, setError] = useState<string | null>(null);
  const plans = catalog.data?.plans ?? [];
  const loading = catalog.loading;
  const error = actionError ?? (catalog.error instanceof Error ? catalog.error.message : null);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanDefinition | null | 'new'>(null);
  const [planToDelete, setPlanToDelete] = useState<SubscriptionPlanDefinition | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!planToDelete) return;
    setDeleting(true);
    try {
      await deletePlatformSubscriptionPlan(planToDelete.id);
      setPlanToDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete plan');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section aria-label="Subscription Plans Catalog" className="admin-card">
      <div className="admin-card-header">
        <div className="admin-card-heading">
          <h2 className="admin-card-title">Subscription Plans Catalog</h2>
          <p className="admin-card-subtext">
            Configure plan durations and pricing for tenant tiers
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedPlan('new')}
          className="admin-btn admin-btn--primary"
        >
          <PlusIcon size={14} />
          <span>Add New Plan</span>
        </button>
      </div>

      <FormAlert variant="error" message={error} style={{ margin: '0.75rem 1.125rem 0' }} />

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              {HEADERS.map((h) => (
                <th key={h} className="admin-th">
                  {h}
                </th>
              ))}
              <th className="admin-th admin-th--right">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="admin-empty-cell">
                  Loading plans catalog...
                </td>
              </tr>
            ) : plans.length === 0 ? (
              <tr>
                <td colSpan={6} className="admin-empty-cell">
                  No plans configured.
                </td>
              </tr>
            ) : (
              plans.map((p) => (
                <AdminPlansTableRow
                  key={p.id}
                  plan={p}
                  onEdit={setSelectedPlan}
                  onDelete={setPlanToDelete}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedPlan && (
        <AdminPlanModal
          plan={selectedPlan === 'new' ? null : selectedPlan}
          onClose={() => setSelectedPlan(null)}
          onSaved={() => {
            setSelectedPlan(null);
          }}
        />
      )}

      {planToDelete && (
        <AdminPlanRetireModal
          planName={planToDelete.name}
          deleting={deleting}
          onConfirm={confirmDelete}
          onClose={() => !deleting && setPlanToDelete(null)}
        />
      )}
    </section>
  );
}
