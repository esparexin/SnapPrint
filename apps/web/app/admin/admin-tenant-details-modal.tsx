'use client';

import React, { useEffect, useState } from 'react';
import { PlatformStudioDetailsResponse, PlatformStudioItem } from '@snapprint/contracts';
import { getPlatformStudioDetails } from '../../src/platform-admin-client';
import { ModalSheetShell } from '../components/modal-sheet-shell';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminSubscriptionOverrideModal } from './admin-subscription-override-modal';
import { AdminTenantFleetSection } from './admin-tenant-fleet-section';
import { AdminTenantOverviewSection } from './admin-tenant-overview-section';
import { AdminTenantStatsSection } from './admin-tenant-stats-section';

export interface AdminTenantDetailsModalProps {
  studio: PlatformStudioItem;
  isOpen: boolean;
  onClose: () => void;
  onConfigurePrinters?: (studioId: string) => void;
}

export function AdminTenantDetailsModal({
  studio,
  isOpen,
  onClose,
  onConfigurePrinters,
}: AdminTenantDetailsModalProps) {
  const [details, setDetails] = useState<PlatformStudioDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOverrideOpen, setIsOverrideOpen] = useState(false);

  const loadDetails = React.useCallback(() => {
    setLoading(true);
    setError(null);
    getPlatformStudioDetails(studio.id)
      .then(setDetails)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to fetch details'))
      .finally(() => setLoading(false));
  }, [studio.id]);

  useEffect(() => {
    if (isOpen) {
      loadDetails();
    }
  }, [isOpen, loadDetails]);

  return (
    <>
      <ModalSheetShell
        isOpen={isOpen}
        onClose={onClose}
        titleId="tenant-details-title"
        maxWidth="42rem"
        title={
          <div>
            <h3 id="tenant-details-title" style={adminLayoutStyles.modalTitle}>
              {studio.name}
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
              /{studio.slug} &bull; {studio.id}
            </p>
          </div>
        }
      >
        <div style={{ padding: '1rem 1.25rem 1.25rem' }}>
          {error && (
            <div role="alert" style={adminLayoutStyles.errorBanner}>
              {error}
            </div>
          )}
          {loading && (
            <p style={{ fontSize: '0.8125rem', color: '#64748b' }}>Loading tenant details...</p>
          )}

          {!loading && details && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <AdminTenantOverviewSection owner={details.owner} studio={details.studio} />
              <AdminTenantStatsSection
                subscription={details.subscription}
                printStats={details.printStats}
                onOverrideSubscription={() => setIsOverrideOpen(true)}
              />
              <AdminTenantFleetSection
                printers={details.printers}
                devices={details.devices}
                studioId={details.studio.id}
                onConfigurePrinters={onConfigurePrinters}
              />
            </div>
          )}
        </div>
      </ModalSheetShell>

      {isOverrideOpen && (
        <AdminSubscriptionOverrideModal
          studioId={studio.id}
          studioName={studio.name}
          isOpen={isOverrideOpen}
          onClose={() => setIsOverrideOpen(false)}
          onUpdated={loadDetails}
        />
      )}
    </>
  );
}
