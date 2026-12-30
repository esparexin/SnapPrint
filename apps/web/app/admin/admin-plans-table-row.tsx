'use client';

import React from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';

export function AdminPlansTableRow({
  plan: p,
  onEdit,
  onDelete,
}: {
  plan: SubscriptionPlanDefinition;
  onEdit: (plan: SubscriptionPlanDefinition) => void;
  onDelete: (plan: SubscriptionPlanDefinition) => void;
}) {
  return (
    <tr>
      <td className="admin-td admin-td--bold">{p.name}</td>
      <td className="admin-td">
        <span
          className={`admin-badge ${
            p.category === 'free' ? 'admin-badge--info' : 'admin-badge--purple'
          }`}
        >
          {p.category === 'free' ? 'Free Plan' : 'Paid Plan'}
        </span>
      </td>
      <td className="admin-td">{p.durationDays} Days</td>
      <td className="admin-td">{p.priceRupees === 0 ? 'Free' : `₹${p.priceRupees}`}</td>
      <td className="admin-td">
        <span
          className={`admin-badge ${p.isActive ? 'admin-badge--success' : 'admin-badge--neutral'}`}
        >
          {p.isActive ? 'Active' : 'Inactive'}
        </span>
      </td>
      <td className="admin-td admin-td--right">
        <div className="admin-row-actions">
          <button
            type="button"
            onClick={() => onEdit(p)}
            className="admin-btn admin-btn--sm admin-btn--secondary"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(p)}
            className="admin-btn admin-btn--sm admin-btn--danger"
          >
            Delete
          </button>
        </div>
      </td>
    </tr>
  );
}
