'use client';

import React from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { StudioAuthorizationState } from '../../src/studio-authorization';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { OperatorView } from './operator-portal-styles';
import { PortalMobileDrawer } from './portal-mobile-drawer';

export interface OperatorPortalProps {
  initialMode?: 'email_otp' | 'register';
  onAuthChange?: (auth: AuthResponse | null) => void;
  onStudioReadyChange?: (ready: boolean, isBound?: boolean, studioId?: string) => void;
  openPairingSignal?: number;
  openMenuSignal?: number;
  orderAcceptance?: { isAcceptingOrders: boolean; toggling: boolean; onToggle: () => void };
  onExternalSignOut?: () => void;
  externalSigningOut?: boolean;
  onClosePortal?: () => void;
  hideHeaderSignOut?: boolean;
  externalNavGuardRef?: React.MutableRefObject<NavGuardFn | null>;
}

interface OperatorPortalDrawerHostProps {
  auth: AuthResponse;
  authState: StudioAuthorizationState;
  studioNames: Record<string, string>;
  activeStudioName?: string;
  activeView: OperatorView;
  showStudioWorkspace: boolean;
  isPcBound: boolean;
  isPlatformAdmin: boolean;
  mobileMenuOpen: boolean;
  orderAcceptance?: { isAcceptingOrders: boolean; toggling: boolean; onToggle: () => void };
  signingOut: boolean;
  onCloseMenu: () => void;
  onNavigate: (view: OperatorView) => void;
  onSelectStudio: (id: string) => void;
  onPairClick: () => void;
  onNavigateAdmin: () => void;
  onSignOut: () => void;
}

export function OperatorPortalOverlays(p: OperatorPortalDrawerHostProps) {
  return (
    <PortalMobileDrawer
      isOpen={p.mobileMenuOpen}
      onClose={p.onCloseMenu}
      studioName={p.activeStudioName}
      activeView={p.activeView}
      can={p.authState.can}
      onNavigate={p.onNavigate}
      activeMemberships={p.authState.activeMemberships}
      selectedStudioId={p.authState.selectedStudioId}
      effectiveRole={p.authState.effectiveRole}
      studioNames={p.studioNames}
      onSelectStudio={p.onSelectStudio}
      canManageOrders={p.showStudioWorkspace && p.authState.can('manage_studio')}
      isAcceptingOrders={p.orderAcceptance?.isAcceptingOrders}
      ordersToggleLoading={p.orderAcceptance?.toggling}
      onToggleOrders={p.orderAcceptance?.onToggle}
      canPair={p.showStudioWorkspace && p.authState.can('manage_printers')}
      isBound={p.isPcBound}
      onPairClick={p.onPairClick}
      isPlatformAdmin={p.isPlatformAdmin}
      onNavigateAdmin={p.onNavigateAdmin}
      onSignOut={p.onSignOut}
      signingOut={p.signingOut}
    />
  );
}
