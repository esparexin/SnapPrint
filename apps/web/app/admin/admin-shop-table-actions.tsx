'use client';

import React from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import { AdminActionMenu, AdminActionMenuItem } from './admin-action-menu';

export function AdminShopTableActionsCell({
  studio,
  onInspect,
  onManageSubscription,
  onManageStatus,
  onConfigurePrinters,
}: {
  studio: PlatformStudioItem;
  onInspect: (studio: PlatformStudioItem) => void;
  onManageSubscription?: (studio: PlatformStudioItem) => void;
  onManageStatus: (studio: PlatformStudioItem) => void;
  onConfigurePrinters?: (studio: PlatformStudioItem) => void;
}) {
  const menuItems: AdminActionMenuItem[] = [];

  if (onConfigurePrinters) {
    menuItems.push({
      id: 'printers',
      label: 'Printers & Pricing',
      onSelect: () => onConfigurePrinters(studio),
    });
  }

  menuItems.push({
    id: 'plan',
    label: 'Manage Plan',
    onSelect: () => (onManageSubscription ? onManageSubscription(studio) : onInspect(studio)),
  });

  menuItems.push({
    id: 'status',
    label: 'Update Status',
    onSelect: () => onManageStatus(studio),
  });

  return (
    <div className="admin-row-actions">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onInspect(studio);
        }}
        className="admin-btn admin-btn--sm admin-btn--secondary"
      >
        Details
      </button>
      <AdminActionMenu label={`More actions for ${studio.name}`} items={menuItems} />
    </div>
  );
}
