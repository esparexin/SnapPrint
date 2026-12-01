'use client';

import React from 'react';
import { DeletedUserItem } from '@snapprint/contracts';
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
    <tr style={adminTableStyles.tr}>
      <td style={adminTableStyles.td}>
        <div style={{ fontWeight: 600, color: '#0f172a' }}>{user.name}</div>
        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{user.email}</div>
        {user.phone && <div style={{ fontSize: '0.6875rem', color: '#94a3b8' }}>{user.phone}</div>}
      </td>
      <td style={adminTableStyles.td}>
        <span
          style={{
            display: 'inline-block',
            padding: '2px 8px',
            borderRadius: '4px',
            fontSize: '0.75rem',
            fontWeight: 600,
            backgroundColor: user.role === 'platform_admin' ? '#f3e8ff' : '#e0f2fe',
            color: user.role === 'platform_admin' ? '#6b21a8' : '#0369a1',
          }}
        >
          {user.role}
        </span>
      </td>
      <td style={adminTableStyles.td}>
        <span style={{ fontSize: '0.8125rem', color: '#334155' }}>
          {user.studioId || 'Global / Platform'}
        </span>
      </td>
      <td style={adminTableStyles.td}>
        <span
          style={{
            display: 'inline-block',
            padding: '2px 8px',
            borderRadius: '4px',
            fontSize: '0.75rem',
            fontWeight: 600,
            backgroundColor: '#fee2e2',
            color: '#991b1b',
          }}
        >
          {user.status === 'closed' ? 'Closed' : 'Deleted'}
        </span>
      </td>
      <td style={adminTableStyles.td}>
        <div style={{ fontSize: '0.8125rem', color: '#334155' }}>{formattedDate}</div>
        <div style={{ fontSize: '0.6875rem', color: '#64748b' }}>by {user.deletedBy}</div>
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
