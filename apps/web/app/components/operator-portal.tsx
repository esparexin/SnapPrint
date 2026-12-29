'use client';

import React, { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { resolveAuthorizedPortalView } from '../../src/portal-navigation';
import { isActivePlatformAdmin, resolveStudioAuthorization } from '../../src/studio-authorization';
import { useOperatorSession } from '../hooks/use-operator-session';
import { usePcAgentStatus } from '../hooks/use-pc-agent-status';
import { StudioLiveContext, useStudioLiveSync } from '../hooks/use-studio-live-sync';
import { usePortalTabRoute } from '../hooks/use-portal-tab-route';
import { usePortalWorkspace } from '../hooks/use-portal-workspace';
import { useRegisterNavGuard } from '../hooks/use-unsaved-changes-guard';
import { OperatorPortalHeader } from './operator-portal-header';
import { OperatorPortalOverlays, type OperatorPortalProps } from './operator-portal-overlays';
import { OperatorPortalStatus } from './operator-portal-status';
import { portalStyles } from './operator-portal-styles';
import { OperatorStudioHub } from './operator-studio-hub';
import { PortalModals } from './portal-modals';
import { PortalScopeContainer } from './portal-scope-container';
import { useStudioNames } from './use-studio-names';

export type { OperatorPortalProps };

const UserProfileModal = dynamic(
  () => import('./user-profile-modal').then((m) => m.UserProfileModal),
  { ssr: false }
);

export function OperatorPortal(props: OperatorPortalProps = {}) {
  const { initialMode = 'email_otp', onAuthChange, hideHeaderSignOut = false } = props;
  const session = useOperatorSession(onAuthChange);
  const { auth, setAuth, loading, sessionError } = session;
  const [selectedStudioId, setSelectedStudioId] = useState<string | null>(null);
  const printerNavGuardRef = useRef<((run: () => void) => void) | null>(null);
  const { activeView, pushView } = usePortalTabRoute(printerNavGuardRef);
  const [showPairingModal, setShowPairingModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [printerSetupTab, setPrinterSetupTab] = useState<'printers' | 'workstations'>('printers');
  const studioNames = useStudioNames(auth?.memberships);
  const guardNav = useCallback(
    (run: () => void) => (printerNavGuardRef.current ? printerNavGuardRef.current(run) : run()),
    []
  );
  useRegisterNavGuard(props.externalNavGuardRef, guardNav);
  const authState = auth ? resolveStudioAuthorization(auth, selectedStudioId) : null;
  const isPlatformScope = authState?.selectedStudioId === 'platform_scope';
  const activeStudioId = !isPlatformScope ? authState?.selectedStudioId || undefined : undefined;
  const activeStudioName =
    authState?.currentMembership?.studioName?.trim() ||
    (activeStudioId ? studioNames[activeStudioId] : undefined);
  const showStudioWorkspace = Boolean(
    authState && authState.uiState === 'ready' && !isPlatformScope && activeStudioId
  );
  const safeView = resolveAuthorizedPortalView(activeView, authState?.can, {
    allowStandaloneSetup: authState?.uiState === 'no_memberships',
  });
  const isPcBound = usePcAgentStatus(activeStudioId);
  const live = useStudioLiveSync(
    showStudioWorkspace && authState?.can('view_orders') ? activeStudioId : undefined,
    Boolean(showStudioWorkspace && authState?.can('view_orders'))
  );
  const { refreshAndSelectStudio, handleOpenPairingOrDetails } = usePortalWorkspace({
    activeView,
    safeView,
    showStudioWorkspace,
    isPcBound,
    activeStudioId,
    openPairingSignal: props.openPairingSignal,
    openMenuSignal: props.openMenuSignal,
    pushView,
    guardNav,
    setAuth,
    setSelectedStudioId,
    setShowPairingModal,
    setMobileMenuOpen,
    setPrinterSetupTab,
    onStudioReadyChange: props.onStudioReadyChange,
  });

  const statusProps = {
    errorBanner: session.errorBanner,
    initialMode,
    onRetry: session.retrySessionCheck,
    onAuthSuccess: session.handleAuthSuccess,
  };
  if (loading) {
    return <OperatorPortalStatus loading sessionError={null} {...statusProps} />;
  }
  if (!auth && sessionError) {
    // Delegates Retry Connection banner to OperatorPortalStatus
    return <OperatorPortalStatus loading={false} sessionError={sessionError} {...statusProps} />;
  }
  if (!auth) {
    return <OperatorPortalStatus loading={false} sessionError={null} {...statusProps} />;
  }
  if (!authState) return null;
  const navigateGuarded = (view: typeof safeView) => guardNav(() => pushView(view));
  const isAdmin = isActivePlatformAdmin(auth);
  return (
    <div style={portalStyles.wrapper}>
      <OperatorPortalHeader
        isPlatformAdmin={isAdmin}
        logoutLoading={session.logoutLoading}
        onLogout={() => guardNav(session.handleLogout)}
        hideSignOut={hideHeaderSignOut}
        onClosePortal={props.onClosePortal ? () => guardNav(props.onClosePortal!) : undefined}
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
          activeView={safeView}
          can={authState.can}
          onNavigate={navigateGuarded}
        />
      </PortalScopeContainer>
      {(showStudioWorkspace || safeView === 'setup') && (
        <StudioLiveContext.Provider value={live}>
          <PortalModals
            studioId={activeStudioId}
            studioName={activeStudioName}
            user={auth.user}
            operatorRole={authState.effectiveRole ?? undefined}
            activeView={safeView}
            inShell={showStudioWorkspace}
            showPairingModal={showPairingModal}
            initialPrinterTab={printerSetupTab}
            printerNavGuardRef={printerNavGuardRef}
            onClosePairing={() => setShowPairingModal(false)}
            onBackToHub={() => guardNav(() => pushView('orders'))}
            onNavigate={navigateGuarded}
            onUserUpdated={(updated) => setAuth({ ...auth, user: updated })}
            onEmailChanged={() => setAuth(null)}
            onSetupComplete={refreshAndSelectStudio}
          />
        </StudioLiveContext.Provider>
      )}
      <OperatorPortalOverlays
        auth={auth}
        authState={authState}
        studioNames={studioNames}
        activeStudioName={activeStudioName}
        activeView={safeView}
        showStudioWorkspace={showStudioWorkspace}
        isPcBound={isPcBound}
        isPlatformAdmin={isAdmin}
        mobileMenuOpen={mobileMenuOpen}
        orderAcceptance={props.orderAcceptance}
        signingOut={props.externalSigningOut ?? session.logoutLoading}
        onCloseMenu={() => setMobileMenuOpen(false)}
        onNavigate={navigateGuarded}
        onSelectStudio={(id) => guardNav(() => setSelectedStudioId(id))}
        onPairClick={handleOpenPairingOrDetails}
        onNavigateAdmin={() => guardNav(() => window.location.assign('/admin'))}
        onSignOut={props.onExternalSignOut ?? (() => guardNav(session.handleLogout))}
      />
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
