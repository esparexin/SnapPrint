'use client';

import React from 'react';
import { DeletedUserItem } from '@snapprint/contracts';
import { resolveStudioContextLabel } from '@snapprint/domain';

export function AdminDeletedUsersRow({ user }: { user: DeletedUserItem }) {
  const formattedDate = new Date(user.deletedAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <tr>
      <td className="admin-td">
        <div className="admin-td--bold">{user.name}</div>
        <div className="admin-td--muted">{user.email}</div>
        {user.phone && <div className="admin-td--muted">{user.phone}</div>}
      </td>
      <td className="admin-td">
        <span
          className={`admin-badge ${
            user.role === 'platform_admin' ? 'admin-badge--purple' : 'admin-badge--info'
          }`}
        >
          {user.role}
        </span>
      </td>
      <td className="admin-td">
        {resolveStudioContextLabel(user.studioId, user.studioName, {
          platformLabel: 'Global / Platform',
          unassignedLabel: 'Global / Platform',
        })}
      </td>
      <td className="admin-td">
        <span className="admin-badge admin-badge--danger">
          {user.status === 'closed' ? 'Closed' : 'Deleted'}
        </span>
      </td>
      <td className="admin-td">
        <div>{formattedDate}</div>
        <div className="admin-td--muted">
          by{' '}
          {user.deletedByLabel ||
            (user.deletedBy === user.id
              ? user.name
              : user.deletedBy === 'system'
                ? 'System'
                : 'Administrator')}
        </div>
      </td>
      <td className="admin-td">
        <span style={{ fontStyle: user.deletionReason ? 'normal' : 'italic' }}>
          {user.deletionReason || 'No reason specified'}
        </span>
      </td>
    </tr>
  );
}
