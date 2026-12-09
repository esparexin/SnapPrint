'use client';

import React from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';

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
  return (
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
        onClick={(e) => {
          e.stopPropagation();
          onInspect(studio);
        }}
        className="admin-btn admin-btn--sm admin-btn--secondary"
      >
        Details
      </button>
      {onConfigurePrinters && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onConfigurePrinters(studio);
          }}
          className="admin-btn admin-btn--sm admin-btn--info"
        >
          Printers
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (onManageSubscription) {
            onManageSubscription(studio);
          } else {
            onInspect(studio);
          }
        }}
        className="admin-btn admin-btn--sm admin-btn--info"
        title="Extend or override subscription"
      >
        Plan
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onManageStatus(studio);
        }}
        className="admin-btn admin-btn--sm admin-btn--secondary"
      >
        Status
      </button>
    </div>
  );
}
