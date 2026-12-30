'use client';

import React from 'react';
import { PlatformUserItem } from '@snapprint/contracts';
import { resolveStudioContextLabel } from '@snapprint/domain';
import { ADMIN_BADGE_CLASS, AdminBadgeTone } from './admin-table-styles';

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
    <tr>
      <td className="admin-td admin-td--bold">
        {user.email}{' '}
        {isSelf && <span style={{ color: 'var(--color-primary)', fontWeight: 500 }}>(You)</span>}
      </td>
      <td className="admin-td">{user.name}</td>
      <td className="admin-td">
        <span className={ADMIN_BADGE_CLASS[roleMeta.tone]}>{roleMeta.label}</span>
      </td>
      <td className="admin-td">
        {resolveStudioContextLabel(
          user.role === 'platform_admin' ? 'platform_scope' : user.studioId,
          user.studioName
        )}
      </td>
      <td className="admin-td">
        <span className={ADMIN_BADGE_CLASS[statusTone]}>
          {user.status === 'active'
            ? 'Active'
            : user.status === 'suspended'
              ? 'Suspended'
              : 'Pending'}
        </span>
      </td>
      <td className="admin-td admin-td--muted">{new Date(user.createdAt).toLocaleDateString()}</td>
      <td className="admin-td admin-td--right">
        {user.role === 'platform_admin' ? (
          <button
            type="button"
            disabled={isSelf || isToggling}
            onClick={() => onToggleStatus(user.id, nextStatus)}
            aria-label={
              isSelf
                ? 'Cannot suspend your own account'
                : `${user.status === 'active' ? 'Suspend' : 'Activate'} ${user.email}`
            }
            className={`admin-btn admin-btn--sm ${
              user.status === 'active' ? 'admin-btn--danger' : 'admin-btn--secondary'
            }`}
          >
            {isToggling ? 'Updating...' : user.status === 'active' ? 'Suspend' : 'Activate'}
          </button>
        ) : (
          <span className="admin-td--muted">Tenant User</span>
        )}
      </td>
    </tr>
  );
}
