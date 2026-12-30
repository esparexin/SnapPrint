'use client';

import React from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import {
  AdminShopTableActionsCell,
  AdminShopTablePrintersCell,
  AdminShopTableSubscriptionCell,
} from './admin-shop-table-cells';
import { ADMIN_BADGE_CLASS, STUDIO_STATUS_META } from './admin-table-styles';

export interface AdminShopTableRowProps {
  studio: PlatformStudioItem;
  onInspect: (studio: PlatformStudioItem) => void;
  onManageStatus: (studio: PlatformStudioItem) => void;
  onManageSubscription?: (studio: PlatformStudioItem) => void;
  onConfigurePrinters?: (studio: PlatformStudioItem) => void;
}

export function AdminShopTableRow({
  studio,
  onInspect,
  onManageStatus,
  onManageSubscription,
  onConfigurePrinters,
}: AdminShopTableRowProps) {
  const statusMeta = STUDIO_STATUS_META[studio.status] || {
    label: studio.status,
    tone: 'neutral' as const,
  };

  return (
    <tr
      onClick={() => onInspect(studio)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onInspect(studio);
        }
      }}
      tabIndex={0}
      aria-label={`View details for ${studio.name}`}
      className="admin-table-row--clickable"
    >
      <td className="admin-td admin-td--bold">{studio.name}</td>
      <td className="admin-td admin-td--mono">/{studio.slug}</td>
      <td className="admin-td">
        <span className={ADMIN_BADGE_CLASS[statusMeta.tone]}>{statusMeta.label}</span>
      </td>
      <td className="admin-td">
        <AdminShopTableSubscriptionCell subscription={studio.subscription} />
      </td>
      <td className="admin-td">
        <AdminShopTablePrintersCell printerCount={studio.printerCount} payment={studio.payment} />
      </td>
      <td className="admin-td admin-td--muted">
        {studio.ownerEmail ? (
          <div>
            <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>
              {studio.ownerEmail}
            </strong>
            {studio.ownerName && <div>{studio.ownerName}</div>}
          </div>
        ) : studio.contactEmail ? (
          <div>{studio.contactEmail}</div>
        ) : (
          <span style={{ fontStyle: 'italic' }}>No email registered</span>
        )}
        {studio.contactPhone && <div>{studio.contactPhone}</div>}
      </td>
      <td className="admin-td admin-td--muted">
        {new Date(studio.createdAt).toLocaleDateString()}
      </td>
      <td className="admin-td admin-td--right" onClick={(e) => e.stopPropagation()}>
        <AdminShopTableActionsCell
          studio={studio}
          onInspect={onInspect}
          onManageSubscription={onManageSubscription}
          onManageStatus={onManageStatus}
          onConfigurePrinters={onConfigurePrinters}
        />
      </td>
    </tr>
  );
}
