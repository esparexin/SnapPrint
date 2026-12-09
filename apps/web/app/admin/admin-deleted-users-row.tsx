'use client';

import React from 'react';
import { DeletedUserItem } from '@snapprint/contracts';
import { resolveStudioContextLabel } from '@snapprint/domain';
import { adminTableStyles } from './admin-table-styles';

export function AdminDeletedUsersRow({ user }: { user: DeletedUserItem }) {
  const formattedDate = new Date(user.deletedAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
      <td style={adminTableStyles.td}>
        <div style={{ fontWeight: 600, color: '#0f172a' }}>{user.name}</div>
        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{user.email}</div>
        {user.phone && <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{user.phone}</div>}
      </td>
      <td style={adminTableStyles.td}>
        <span
          className={`admin-badge ${
            user.role === 'platform_admin' ? 'admin-badge--purple' : 'admin-badge--info'
          }`}
        >
          {user.role}
        </span>
      </td>
      <td style={adminTableStyles.td}>
        <span style={{ fontSize: '0.8125rem', color: '#334155' }}>
          {resolveStudioContextLabel(user.studioId, user.studioName, {
            platformLabel: 'Global / Platform',
            unassignedLabel: 'Global / Platform',
          })}
        </span>
      </td>
      <td style={adminTableStyles.td}>
        <span className="admin-badge admin-badge--danger">
          {user.status === 'closed' ? 'Closed' : 'Deleted'}
        </span>
      </td>
      <td style={adminTableStyles.td}>
        <div style={{ fontSize: '0.8125rem', color: '#334155' }}>{formattedDate}</div>
        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
          by{' '}
          {user.deletedByLabel ||
            (user.deletedBy === user.id
              ? user.name
              : user.deletedBy === 'system'
                ? 'System'
                : 'Administrator')}
        </div>
      </td>
      <td style={adminTableStyles.td}>
        <span
          style={{
            fontSize: '0.8125rem',
            color: '#475569',
            fontStyle: user.deletionReason ? 'normal' : 'italic',
          }}
        >
          {user.deletionReason || 'No reason specified'}
        </span>
      </td>
    </tr>
  );
}
