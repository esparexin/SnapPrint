'use client';

import React from 'react';
import { ErrorPageView } from './error-page-view';

interface PortalMembershipStatusProps {
  uiState: 'no_memberships' | 'access_denied';
  selectedStudioId: string | null;
  onResetStudio: () => void;
  onOpenWizard?: () => void;
  onOpenAccountSettings?: () => void;
}

export function PortalMembershipStatus({
  uiState,
  selectedStudioId,
  onResetStudio,
  onOpenWizard,
  onOpenAccountSettings,
}: PortalMembershipStatusProps) {
  if (uiState === 'no_memberships') {
    return (
      <ErrorPageView
        embedded
        headingLevel="h2"
        statusLabel="Shop Setup Required"
        title="No Active Studio Memberships"
        description="Your operator account is active, but you have not yet set up a shop or been granted access."
        contextNote="This is an account configuration step, not a printer hardware error."
        illustration="missing-paper"
        badgeTone="info"
        primaryAction={
          onOpenWizard
            ? { kind: 'button', label: 'Set Up Your Shop', onClick: onOpenWizard }
            : undefined
        }
        secondaryAction={
          onOpenAccountSettings
            ? { kind: 'button', label: 'Account Settings', onClick: onOpenAccountSettings }
            : undefined
        }
      />
    );
  }

  return (
    <ErrorPageView
      embedded
      headingLevel="h2"
      statusLabel="403 • Access Restricted"
      title="Access Denied"
      description={
        selectedStudioId
          ? 'You do not have an active membership for the selected shop.'
          : 'You do not have an active membership for this shop.'
      }
      contextNote="Access boundaries protect each shop’s orders, printers, and customer documents."
      illustration="restricted-access"
      badgeTone="warning"
      primaryAction={{
        kind: 'button',
        label: 'Reset to Authorized Studio',
        onClick: onResetStudio,
      }}
      secondaryAction={{ kind: 'link', label: 'Return to Home', href: '/' }}
    />
  );
}
