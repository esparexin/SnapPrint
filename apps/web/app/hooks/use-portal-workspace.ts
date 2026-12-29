'use client';

import { useEffect } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { fetchCurrentUser } from '../../src/auth-client';
import { clearStudioCache } from '../../src/workspace-client';
import { OperatorView } from '../components/operator-portal-styles';
import { useMobileKeyboard } from './use-mobile-keyboard';

interface UsePortalWorkspaceParams {
  activeView: OperatorView;
  safeView: OperatorView;
  showStudioWorkspace: boolean;
  isPcBound: boolean;
  activeStudioId?: string;
  openPairingSignal?: number;
  openMenuSignal?: number;
  pushView: (view: OperatorView) => void;
  guardNav: (run: () => void) => void;
  setAuth: (auth: AuthResponse | null) => void;
  setSelectedStudioId: (id: string | null) => void;
  setShowPairingModal: (open: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setPrinterSetupTab: (tab: 'printers' | 'workstations') => void;
  onStudioReadyChange?: (ready: boolean, isBound?: boolean, studioId?: string) => void;
}

export function usePortalWorkspace(p: UsePortalWorkspaceParams) {
  useMobileKeyboard();
  const {
    activeView,
    safeView,
    showStudioWorkspace,
    isPcBound,
    activeStudioId,
    openPairingSignal,
    openMenuSignal,
    pushView,
    guardNav,
    setAuth,
    setSelectedStudioId,
    setShowPairingModal,
    setMobileMenuOpen,
    setPrinterSetupTab,
    onStudioReadyChange,
  } = p;

  const refreshAndSelectStudio = async (saved?: { id?: string } | null) => {
    pushView('orders');
    if (saved?.id) clearStudioCache(saved.id);
    const fresh = await fetchCurrentUser().catch(() => null);
    if (fresh) setAuth(fresh);
    if (saved?.id) setSelectedStudioId(saved.id);
  };

  const handleOpenPairingOrDetails = () => {
    if (!isPcBound) return setShowPairingModal(true);
    guardNav(() => {
      pushView('printer_setup');
      setPrinterSetupTab('workstations');
    });
  };

  useEffect(() => {
    if (openPairingSignal && openPairingSignal > 0) handleOpenPairingOrDetails();
  }, [openPairingSignal]);

  useEffect(() => {
    if (openMenuSignal && openMenuSignal > 0) setMobileMenuOpen(true);
  }, [openMenuSignal]);

  useEffect(() => {
    if (showStudioWorkspace && safeView !== activeView) pushView(safeView);
  }, [showStudioWorkspace, safeView, activeView, pushView]);

  useEffect(() => {
    onStudioReadyChange?.(
      showStudioWorkspace,
      isPcBound,
      showStudioWorkspace ? activeStudioId : undefined
    );
  }, [showStudioWorkspace, isPcBound, activeStudioId, onStudioReadyChange]);

  return { refreshAndSelectStudio, handleOpenPairingOrDetails };
}
