'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AuthResponse } from '@snapprint/contracts';
import { fetchCurrentUser } from '../../src/auth-client';
import { isActivePlatformAdmin, resolveStudioAuthorization } from '../../src/studio-authorization';
import { useOperatorSession } from '../hooks/use-operator-session';
import { usePcAgentStatus } from '../hooks/use-pc-agent-status';
import { StudioLiveContext, useStudioLiveSync } from '../hooks/use-studio-live-sync';
import { usePortalTabRoute } from '../hooks/use-portal-tab-route';
import { type NavGuardFn, useRegisterNavGuard } from '../hooks/use-unsaved-changes-guard';
import { OperatorPortalHeader } from './operator-portal-header';
import { portalStyles } from './operator-portal-styles';
import { OperatorStudioHub } from './operator-studio-hub';
import { PortalModals } from './portal-modals';
import { PortalScopeContainer } from './portal-scope-container';
import { PortalUnauthenticated } from './portal-unauthenticated';
import { useStudioNames } from './use-studio-names';

const UserProfileModal = dynamic(
  () => import('./user-profile-modal').then((m) => m.UserProfileModal),
  { ssr: false }
);

export interface OperatorPortalProps {
  initialMode?: 'email_otp' | 'register';
  onAuthChange?: (auth: AuthResponse | null) => void;
  onStudioReadyChange?: (ready: boolean, isBound?: boolean, studioId?: string) => void;
  openPairingSignal?: number;
  onClosePortal?: () => void;
  hideHeaderSignOut?: boolean;
  externalNavGuardRef?: React.MutableRefObject<NavGuardFn | null>;
}

export function OperatorPortal({
  initialMode = 'email_otp',
  onAuthChange,
  onStudioReadyChange,
  openPairingSignal,
  onClosePortal,
  hideHeaderSignOut = false,
  externalNavGuardRef,
}: OperatorPortalProps = {}) {
  const session = useOperatorSession(onAuthChange);
  const { auth, setAuth, loading, sessionError } = session;
  const [selectedStudioId, setSelectedStudioId] = useState<string | null>(null);
  const printerNavGuardRef = useRef<((run: () => void) => void) | null>(null);
  const { activeView, pushView } = usePortalTabRoute(printerNavGuardRef);
  const [showPairingModal, setShowPairingModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [printerSetupTab, setPrinterSetupTab] = useState<'printers' | 'workstations'>('printers');
  const studioNames = useStudioNames(auth?.memberships);
  const guardNav = useCallback(
    (run: () => void) => (printerNavGuardRef.current ? printerNavGuardRef.current(run) : run()),
    []
  );
  useRegisterNavGuard(externalNavGuardRef, guardNav);
  const authState = auth ? resolveStudioAuthorization(auth, selectedStudioId) : null;
  const isPlatformScope = authState?.selectedStudioId === 'platform_scope';
  const activeStudioId = !isPlatformScope ? authState?.selectedStudioId || undefined : undefined;
  const activeStudioName =
    authState?.currentMembership?.studioName?.trim() ||
    (activeStudioId ? studioNames[activeStudioId] : undefined);
  const showStudioWorkspace = Boolean(
    authState && authState.uiState === 'ready' && !isPlatformScope && activeStudioId
  );
  const isPcBound = usePcAgentStatus(activeStudioId);
  const live = useStudioLiveSync(
    showStudioWorkspace && authState?.can('view_orders') ? activeStudioId : undefined,
    activeView === 'orders'
  );
  const refreshAndSelectStudio = async (saved?: { id?: string } | null) => {
    pushView('orders');
    const fresh = await fetchCurrentUser().catch(() => null);
    if (fresh) setAuth(fresh);
    if (saved?.id) setSelectedStudioId(saved.id);
  };
  function handleOpenPairingOrDetails() {
    if (!isPcBound) return setShowPairingModal(true);
    guardNav(() => (pushView('printer_setup'), setPrinterSetupTab('workstations')));
  }
  useEffect(() => {
    if (openPairingSignal && openPairingSignal > 0) handleOpenPairingOrDetails();
  }, [openPairingSignal]);
  useEffect(() => {
    onStudioReadyChange?.(
      showStudioWorkspace,
      isPcBound,
      showStudioWorkspace ? activeStudioId : undefined
    );
  }, [showStudioWorkspace, isPcBound, activeStudioId, onStudioReadyChange]);

  if (loading) {
    return (
      <div role="status" style={portalStyles.loading}>
        <p style={{ fontSize: '1.125rem', color: '#4b5563' }}>Verifying operator session...</p>
      </div>
    );
  }
  if (!auth && sessionError) {
    return (
      <div role="alert" style={{ ...portalStyles.loading, maxWidth: '440px', margin: '2rem auto' }}>
        <div style={portalStyles.alert}>{sessionError}</div>
        <button type="button" onClick={session.retrySessionCheck} className="portal-signout-btn">
          Retry Connection
        </button>
      </div>
    );
  }
  if (!auth) {
    return (
      <PortalUnauthenticated
        initialMode={initialMode}
        errorBanner={session.errorBanner}
        onSuccess={session.handleAuthSuccess}
      />
    );
  }
  if (!authState) return null;
  return (
    <div style={portalStyles.wrapper}>
      <OperatorPortalHeader
        isPlatformAdmin={isActivePlatformAdmin(auth)}
        logoutLoading={session.logoutLoading}
        onLogout={() => guardNav(session.handleLogout)}
        hideSignOut={hideHeaderSignOut}
        onClosePortal={onClosePortal ? () => guardNav(onClosePortal) : undefined}
        onNavigateAdmin={() => guardNav(() => window.location.assign('/admin'))}
        studioName={activeStudioName}
        studioId={activeStudioId}
        isBound={isPcBound}
        onOpenPairing={handleOpenPairingOrDetails}
      />
      {session.errorBanner && (
        <div role="alert" style={portalStyles.alert}>
          {session.errorBanner}
        </div>
      )}
      <PortalScopeContainer
        authState={authState}
        selectedStudioId={selectedStudioId}
        studioNames={studioNames}
        onResetStudio={() => guardNav(() => setSelectedStudioId(null))}
        onOpenWizard={() => guardNav(() => pushView('setup'))}
        onOpenAccountSettings={() => guardNav(() => setShowAccountModal(true))}
        onSelectStudio={(id) => guardNav(() => setSelectedStudioId(id))}
      >
        <OperatorStudioHub
          studioId={activeStudioId}
          activeView={activeView}
          can={authState.can}
          onNavigate={(view) => guardNav(() => pushView(view))}
        />
      </PortalScopeContainer>
      {(showStudioWorkspace || activeView === 'setup') && (
        <StudioLiveContext.Provider value={live}>
          <PortalModals
            studioId={activeStudioId}
            studioName={activeStudioName}
            user={auth.user}
            operatorRole={authState.effectiveRole ?? undefined}
            activeView={activeView}
            inShell={showStudioWorkspace}
            showPairingModal={showPairingModal}
            initialPrinterTab={printerSetupTab}
            printerNavGuardRef={printerNavGuardRef}
            onClosePairing={() => setShowPairingModal(false)}
            onBackToHub={() => guardNav(() => pushView('orders'))}
            onUserUpdated={(updated) => setAuth({ ...auth, user: updated })}
            onEmailChanged={() => setAuth(null)}
            onSetupComplete={refreshAndSelectStudio}
          />
        </StudioLiveContext.Provider>
      )}
      {showAccountModal && (
        <UserProfileModal
          isOpen
          user={auth.user}
          allowAccountClosure={authState.effectiveRole !== 'platform_admin'}
          onClose={() => setShowAccountModal(false)}
          onUserUpdated={(updated) => setAuth({ ...auth, user: updated })}
          onEmailChanged={() => (setShowAccountModal(false), setAuth(null))}
        />
      )}
    </div>
  );
}
