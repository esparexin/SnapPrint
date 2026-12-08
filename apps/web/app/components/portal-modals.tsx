'use client';

import React, { useEffect, useState } from 'react';
import { Studio, User } from '@snapprint/contracts';
import { StudioOnboardingProfile } from '../../src/studio-client';
import { createFallbackStudio, fetchStudio } from '../../src/workspace-client';
import { AgentPairingModal } from './agent-pairing-modal';
import { OperatorView } from './operator-portal-header';
import { PortalModalSection } from './portal-modal-section';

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
  onEmailChanged?: () => void;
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
  onEmailChanged,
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

  const content = (
    <>
      <PortalModalSection
        studioId={studioId}
        studioSlug={studioSlug}
        currentStudio={currentStudio}
        fetchedStudio={fetchedStudio}
        user={user}
        operatorRole={operatorRole}
        activeView={activeView}
        inShell={inShell}
        initialPrinterTab={initialPrinterTab}
        printerNavGuardRef={printerNavGuardRef}
        onClose={handleClose}
        onUpdatedStudio={setFetchedStudio}
        onUserUpdated={onUserUpdated}
        onEmailChanged={onEmailChanged}
        onSetupComplete={onSetupComplete}
      />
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
