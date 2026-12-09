'use client';

import React from 'react';
import { PlatformUserItem } from '@snapprint/contracts';
import { ADMIN_BADGE_CLASS, AdminBadgeTone, adminTableStyles } from './admin-table-styles';

export interface AdminUserTableRowProps {
  user: PlatformUserItem;
  currentUserId?: string;
  isToggling?: boolean;
  onToggleStatus: (userId: string, targetStatus: 'active' | 'suspended') => void;
}

const ROLE_META: Record<string, { tone: AdminBadgeTone; label: string }> = {
  platform_admin: { tone: 'purple', label: 'Platform Admin' },
  studio_owner: { tone: 'info', label: 'Studio Owner' },
  studio_staff: { tone: 'neutral', label: 'Studio Staff' },
};

export function AdminUserTableRow({
  user,
  currentUserId,
  isToggling,
  onToggleStatus,
}: AdminUserTableRowProps) {
  const roleMeta = ROLE_META[user.role] || ROLE_META.studio_staff;
  const isSelf = currentUserId === user.id;
  const nextStatus = user.status === 'active' ? 'suspended' : 'active';
  const statusTone: AdminBadgeTone =
    user.status === 'active' ? 'success' : user.status === 'suspended' ? 'danger' : 'warning';

  return (
    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
      <td style={adminTableStyles.tdBold}>
        <div>{user.email}</div>
        <div
          style={{
            fontSize: '0.75rem',
            color: '#94a3b8',
            fontFamily: 'monospace',
            fontWeight: 400,
          }}
        >
          {user.id} {isSelf && <span style={{ color: '#0284c7' }}>(You)</span>}
        </div>
      </td>
      <td style={adminTableStyles.td}>{user.name}</td>
      <td style={adminTableStyles.td}>
        <span className={ADMIN_BADGE_CLASS[roleMeta.tone]}>{roleMeta.label}</span>
      </td>
      <td style={adminTableStyles.td}>
        <code style={{ fontSize: '0.75rem', color: '#475569' }}>
          {user.studioId || (user.role === 'platform_admin' ? 'platform_scope' : 'unassigned')}
        </code>
      </td>
      <td style={adminTableStyles.td}>
        <span className={ADMIN_BADGE_CLASS[statusTone]}>
          {user.status === 'active'
            ? 'Active'
            : user.status === 'suspended'
              ? 'Suspended'
              : 'Pending'}
        </span>
      </td>
      <td style={adminTableStyles.tdMuted}>{new Date(user.createdAt).toLocaleDateString()}</td>
      <td style={adminTableStyles.tdRight}>
        {user.role === 'platform_admin' ? (
          <button
            type="button"
            disabled={isSelf || isToggling}
            onClick={() => onToggleStatus(user.id, nextStatus)}
            title={isSelf ? 'Cannot suspend your own account' : undefined}
            className={`admin-btn admin-btn--sm ${
              user.status === 'active' ? 'admin-btn--danger' : 'admin-btn--secondary'
            }`}
          >
            {isToggling ? 'Updating...' : user.status === 'active' ? 'Suspend' : 'Activate'}
          </button>
        ) : (
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Tenant User</span>
        )}
      </td>
    </tr>
  );
}
