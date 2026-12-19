'use client';

import React from 'react';
import { StudioAuthorizationState } from '../../src/studio-authorization';
import { PlatformScopeHub } from './platform-scope-hub';
import { PortalMembershipStatus } from './portal-membership-status';
import { StudioSelector } from './studio-selector';

interface PortalScopeContainerProps {
  authState: StudioAuthorizationState;
  selectedStudioId: string | null;
  studioNames: Record<string, string>;
  onResetStudio: () => void;
  onOpenWizard: () => void;
  onOpenAccountSettings?: () => void;
  onSelectStudio: (id: string | null) => void;
  children: React.ReactNode;
}

export function PortalScopeContainer({
  authState,
  selectedStudioId,
  studioNames,
  onResetStudio,
  onOpenWizard,
  onOpenAccountSettings,
  onSelectStudio,
  children,
}: PortalScopeContainerProps) {
  if (authState.uiState === 'no_memberships' || authState.uiState === 'access_denied') {
    return (
      <PortalMembershipStatus
        uiState={authState.uiState}
        selectedStudioId={selectedStudioId}
        onResetStudio={onResetStudio}
        onOpenWizard={onOpenWizard}
        onOpenAccountSettings={onOpenAccountSettings}
      />
    );
  }

  if (authState.uiState !== 'ready') return null;

  return (
    <div>
      <div className="portal-desktop-only-block">
        <StudioSelector
          activeMemberships={authState.activeMemberships}
          selectedStudioId={authState.selectedStudioId}
          onSelectStudio={onSelectStudio}
          effectiveRole={authState.effectiveRole}
          studioNames={studioNames}
        />
      </div>
      {authState.selectedStudioId === 'platform_scope' ? (
        <PlatformScopeHub onOpenWizard={onOpenWizard} />
      ) : (
        children
      )}
    </div>
  );
}
