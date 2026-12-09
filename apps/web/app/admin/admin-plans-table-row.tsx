'use client';

import React from 'react';
import { SubscriptionPlanDefinition } from '@snapprint/contracts';
import { adminTableStyles } from './admin-table-styles';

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
    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
      <td style={adminTableStyles.tdBold}>
        <div>{p.name}</div>
        <div
          style={{
            fontSize: '0.75rem',
            color: '#94a3b8',
            fontWeight: 400,
            fontFamily: 'monospace',
          }}
        >
          {p.id}
        </div>
      </td>
      <td style={adminTableStyles.td}>
        <span
          className={`admin-badge ${
            p.category === 'free' ? 'admin-badge--info' : 'admin-badge--purple'
          }`}
        >
          {p.category === 'free' ? 'Free Plan' : 'Paid Plan'}
        </span>
      </td>
      <td style={adminTableStyles.td}>{p.durationDays} Days</td>
      <td style={adminTableStyles.td}>{p.priceRupees === 0 ? 'Free' : `₹${p.priceRupees}`}</td>
      <td style={adminTableStyles.td}>
        <span
          className={`admin-badge ${p.isActive ? 'admin-badge--success' : 'admin-badge--neutral'}`}
        >
          {p.isActive ? 'Active' : 'Inactive'}
        </span>
      </td>
      <td style={adminTableStyles.tdRight}>
        <div
          style={{
            display: 'inline-flex',
            gap: '0.35rem',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
          }}
        >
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
