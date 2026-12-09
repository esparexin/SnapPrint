'use client';

import React from 'react';
import { Studio, User } from '@snapprint/contracts';
import { StudioOnboardingProfile } from '../../src/studio-client';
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

export interface PortalModalSectionProps {
  studioId?: string;
  studioSlug?: string;
  currentStudio: Studio | null;
  fetchedStudio: Studio | null;
  user?: User;
  operatorRole?: string;
  activeView?: OperatorView;
  inShell: boolean;
  initialPrinterTab?: 'printers' | 'workstations';
  printerNavGuardRef?: React.MutableRefObject<((run: () => void) => void) | null>;
  onClose: () => void;
  onUpdatedStudio: (studio: Studio) => void;
  onUserUpdated?: (updated: User) => void;
  onEmailChanged?: () => void;
  onSetupComplete: (saved: StudioOnboardingProfile | null) => void;
}

export function PortalModalSection({
  studioId,
  studioSlug,
  currentStudio,
  fetchedStudio,
  user,
  operatorRole,
  activeView,
  inShell,
  initialPrinterTab,
  printerNavGuardRef,
  onClose,
  onUpdatedStudio,
  onUserUpdated,
  onEmailChanged,
  onSetupComplete,
}: PortalModalSectionProps) {
  if (activeView === 'setup') {
    return (
      <SetupWizardModal
        studioId={studioId}
        inShell={inShell}
        navGuardRef={printerNavGuardRef}
        onComplete={(saved) => (onSetupComplete(saved), onClose())}
        onClose={onClose}
      />
    );
  }
  if (!studioId || !currentStudio) return null;

  const resolvedStudioName = currentStudio.name?.trim() || undefined;
  const base = { studioId, studioName: resolvedStudioName, onClose, inShell };
  const studioKey = `${studioId}-${fetchedStudio?.updatedAt || 'init'}`;
  const formProps = { ...base, studio: currentStudio, onUpdated: onUpdatedStudio };
  const qrStudio = {
    id: studioId,
    slug: currentStudio.slug || studioSlug,
    name: resolvedStudioName,
  };

  const views: Partial<Record<OperatorView, React.ReactNode>> = {
    orders: (
      <OrderFulfillmentView
        studioId={studioId}
        studioName={resolvedStudioName || 'Current Shop'}
        onClose={inShell ? undefined : onClose}
      />
    ),
    printer_setup: (
      <PrinterPageSetupView
        studioId={studioId}
        studioName={resolvedStudioName}
        studio={fetchedStudio ?? undefined}
        initialTab={initialPrinterTab}
        navGuardRef={printerNavGuardRef}
        onClose={inShell ? undefined : onClose}
      />
    ),
    staff: <StaffManagementModal {...base} />,
    qr: <StudioQrModal studio={qrStudio} onClose={onClose} inShell={inShell} />,
    profile: <ShopProfileModal key={studioKey} {...formProps} navGuardRef={printerNavGuardRef} />,
    payment: <ShopPaymentModal key={studioKey} {...formProps} navGuardRef={printerNavGuardRef} />,
    subscription: <StudioSubscriptionModal {...base} />,
    user_profile: user ? (
      <UserProfileModal
        isOpen
        user={user}
        inShell={inShell}
        navGuardRef={printerNavGuardRef}
        allowAccountClosure={operatorRole !== 'platform_admin'}
        onClose={onClose}
        onUserUpdated={(u) => onUserUpdated?.(u)}
        onEmailChanged={onEmailChanged}
      />
    ) : null,
  };

  return activeView ? <>{views[activeView] || null}</> : null;
}
