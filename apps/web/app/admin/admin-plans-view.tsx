'use client';

import React, { useState } from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';
import { deletePlatformSubscriptionPlan } from '../../src/platform-plans-client';
import { useAdminPlanCatalog } from './use-admin-plan-catalog';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminPlanModal } from './admin-plan-modal';
import { AdminPlanRetireModal } from './admin-plan-retire-modal';
import { AdminPlansTableRow } from './admin-plans-table-row';
import { adminTableStyles } from './admin-table-styles';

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
        <div>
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
          + Add New Plan
        </button>
      </div>

      {error && (
        <div role="alert" style={{ ...adminLayoutStyles.errorBanner, margin: '0.75rem 1.25rem 0' }}>
          {error}
        </div>
      )}

      <div className="admin-table-wrap">
        <table style={adminTableStyles.table}>
          <thead style={adminTableStyles.thead}>
            <tr>
              {HEADERS.map((h) => (
                <th key={h} style={adminTableStyles.th}>
                  {h}
                </th>
              ))}
              <th style={adminTableStyles.thRight}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={adminTableStyles.emptyCell}>
                  Loading plans catalog...
                </td>
              </tr>
            ) : plans.length === 0 ? (
              <tr>
                <td colSpan={6} style={adminTableStyles.emptyCell}>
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
