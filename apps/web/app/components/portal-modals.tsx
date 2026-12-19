'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { Studio, User } from '@snapprint/contracts';
import { operatorRequestKey, STUDIO_RECONCILE_MS } from '../../src/operator-requests';
import { browserRequests } from '../../src/request-store';
import { StudioOnboardingProfile } from '../../src/studio-client';
import { createFallbackStudio, fetchStudio } from '../../src/workspace-client';
import { useServerRequest } from '../hooks/use-server-request';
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
  const studioKey = studioId ? operatorRequestKey(studioId, 'studio') : null;
  const studioQuery = useServerRequest(
    studioKey,
    (signal) => fetchStudio(studioId!, undefined, signal),
    { staleMs: STUDIO_RECONCILE_MS }
  );
  const fetchedStudio = studioQuery.data?.studio ?? null;
  const studioLoading = Boolean(studioId && studioQuery.loading);
  const studioError =
    studioQuery.error instanceof Error
      ? studioQuery.error.message
      : studioQuery.error
        ? 'Failed to load shop settings.'
        : null;

  if (!studioId && !isSetup) return null;
  const currentStudio =
    fetchedStudio || (studioId ? createFallbackStudio(studioId, studioSlug, studioName) : null);
  const handleClose = () => onBackToHub?.();
  const handleUpdatedStudio = (updated: Studio) => {
    if (!studioKey) return;
    browserRequests.update<{ studio: Studio; role: string; permissions: string[] }>(
      studioKey,
      (prev) => ({ ...prev, studio: updated })
    );
  };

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
        onRetryStudio={() => void studioQuery.refresh()}
        user={user}
        operatorRole={operatorRole}
        activeView={activeView}
        inShell={inShell}
        initialPrinterTab={initialPrinterTab}
        printerNavGuardRef={printerNavGuardRef}
        onClose={handleClose}
        onUpdatedStudio={handleUpdatedStudio}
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
