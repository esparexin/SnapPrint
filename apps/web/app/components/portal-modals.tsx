'use client';

import React, { useEffect, useState } from 'react';
import { Studio, User } from '@snapprint/contracts';
import { StudioOnboardingProfile } from '../../src/studio-client';
import { createFallbackStudio, fetchStudio } from '../../src/workspace-client';
import { AgentPairingModal } from './agent-pairing-modal';
import { OperatorView } from './operator-portal-header';
import { OrderFulfillmentView } from './order-fulfillment-view';
import { PrinterPageSetupView } from './printer-page-setup-view';
import { SetupWizardModal } from './setup-wizard-modal';
import { ShopPaymentModal } from './shop-payment-modal';
import { ShopProfileModal } from './shop-profile-modal';
import { StaffManagementModal } from './staff-management-modal';
import { StudioQrModal } from './studio-qr-modal';
import { StudioSubscriptionModal } from './studio-subscription-modal';
import { UserProfileModal } from './user-profile-modal';

export interface PortalModalsProps {
  studioId?: string;
  studioName?: string;
  studioSlug?: string;
  user?: User;
  operatorRole?: string;
  activeView?: OperatorView;
  inShell?: boolean;
  showPairingModal?: boolean;
  initialPrinterTab?: 'printers' | 'workstations';
  printerNavGuardRef?: React.MutableRefObject<((run: () => void) => void) | null>;
  onClosePairing?: () => void;
  onBackToHub?: () => void;
  onUserUpdated?: (updated: User) => void;
  onSetupComplete: (saved: StudioOnboardingProfile | null) => void;
}

export function PortalModals({
  studioId,
  studioName,
  studioSlug,
  user,
  operatorRole,
  activeView,
  inShell = false,
  showPairingModal = false,
  initialPrinterTab,
  printerNavGuardRef,
  onClosePairing,
  onBackToHub,
  onUserUpdated,
  onSetupComplete,
}: PortalModalsProps) {
  const isSetup = activeView === 'setup';
  const [fetchedStudio, setFetchedStudio] = useState<Studio | null>(null);

  useEffect(() => {
    let mounted = true;
    setFetchedStudio(null);
    if (!studioId) return;
    fetchStudio(studioId)
      .then((data) => mounted && data?.studio && setFetchedStudio(data.studio))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [studioId]);

  if (!studioId && !isSetup) return null;
  const currentStudio =
    fetchedStudio || (studioId ? createFallbackStudio(studioId, studioSlug, studioName) : null);
  const handleClose = () => onBackToHub?.();
  const studioKey = `${studioId || 'none'}-${fetchedStudio?.updatedAt || 'init'}`;

  const renderSection = (): React.ReactNode => {
    if (isSetup) {
      return (
        <SetupWizardModal
          studioId={studioId}
          inShell={inShell}
          onComplete={(saved) => (onSetupComplete(saved), onBackToHub?.())}
          onClose={handleClose}
        />
      );
    }
    if (!studioId || !currentStudio) return null;
    const base = { studioId, studioName: currentStudio.name, onClose: handleClose, inShell };
    const qrStudio = {
      id: studioId,
      slug: currentStudio.slug || studioSlug,
      name: currentStudio.name,
    };
    const formProps = { ...base, studio: currentStudio, onUpdated: setFetchedStudio };
    const views: Partial<Record<OperatorView, React.ReactNode>> = {
      orders: (
        <OrderFulfillmentView
          studioId={studioId}
          studioName={currentStudio.name}
          operatorRole={operatorRole}
          paymentPolicy={currentStudio.settings.paymentPolicy}
          onClose={inShell ? undefined : handleClose}
        />
      ),
      printer_setup: (
        <PrinterPageSetupView
          studioId={studioId}
          studioName={currentStudio.name}
          studio={fetchedStudio ?? undefined}
          initialTab={initialPrinterTab}
          navGuardRef={printerNavGuardRef}
          onClose={inShell ? undefined : handleClose}
        />
      ),
      staff: <StaffManagementModal {...base} />,
      qr: <StudioQrModal studio={qrStudio} onClose={handleClose} inShell={inShell} />,
      profile: <ShopProfileModal key={studioKey} {...formProps} />,
      payment: <ShopPaymentModal key={studioKey} {...formProps} />,
      subscription: <StudioSubscriptionModal {...base} />,
      user_profile: user ? (
        <UserProfileModal
          isOpen
          user={user}
          inShell={inShell}
          onClose={handleClose}
          onUserUpdated={(u) => onUserUpdated?.(u)}
        />
      ) : null,
    };
    return activeView ? views[activeView] || null : null;
  };

  const content = (
    <>
      {renderSection()}
      {showPairingModal && studioId && (
        <AgentPairingModal
          studioId={studioId}
          studioName={currentStudio?.name || studioName}
          onClose={() => onClosePairing?.()}
        />
      )}
    </>
  );

  if (!inShell || !activeView) return content;
  return (
    <div role="tabpanel" aria-labelledby={`portal-tab-${activeView}`}>
      {content}
    </div>
  );
}
