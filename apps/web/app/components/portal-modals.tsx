'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Studio, User } from '@snapprint/contracts';
import { StudioOnboardingProfile } from '../../src/studio-client';
import { createFallbackStudio, fetchStudio } from '../../src/workspace-client';
import { OperatorView } from './operator-portal-header';
import { PortalModalSection } from './portal-modal-section';
import { PortalNotificationBar } from './portal-notification-bar';

const AgentPairingModal = dynamic(
  () => import('./agent-pairing-modal').then((m) => m.AgentPairingModal),
  { ssr: false }
);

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
  onNavigate?: (view: OperatorView) => void;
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
  onNavigate,
  onUserUpdated,
  onEmailChanged,
  onSetupComplete,
}: PortalModalsProps) {
  const isSetup = activeView === 'setup';
  const [fetchedStudio, setFetchedStudio] = useState<Studio | null>(null);
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let mounted = true;
    setFetchedStudio(null);
    setStudioError(null);
    if (!studioId) {
      setStudioLoading(false);
      return;
    }
    setStudioLoading(true);
    fetchStudio(studioId)
      .then((data) => {
        if (!mounted) return;
        if (data?.studio) setFetchedStudio(data.studio);
      })
      .catch((err) => {
        if (!mounted) return;
        setStudioError(err instanceof Error ? err.message : 'Failed to load shop settings.');
      })
      .finally(() => {
        if (mounted) setStudioLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [studioId, reloadNonce]);

  if (!studioId && !isSetup) return null;
  const currentStudio =
    fetchedStudio || (studioId ? createFallbackStudio(studioId, studioSlug, studioName) : null);
  const handleClose = () => onBackToHub?.();

  const content = (
    <>
      {inShell && <PortalNotificationBar onNavigate={onNavigate} />}
      <PortalModalSection
        studioId={studioId}
        studioSlug={studioSlug}
        currentStudio={currentStudio}
        fetchedStudio={fetchedStudio}
        studioLoading={studioLoading}
        studioError={studioError}
        onRetryStudio={() => setReloadNonce((n) => n + 1)}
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
