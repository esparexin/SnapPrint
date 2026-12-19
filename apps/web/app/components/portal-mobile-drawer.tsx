'use client';

import React from 'react';
import { Permission, UserMembership, UserRole } from '@snapprint/contracts';
import { getVisiblePortalTabs } from '../../src/portal-navigation';
import { useDialog } from '../hooks/use-dialog';
import { useOnlineStatus } from '../hooks/use-portal-pwa';
import { OperatorView } from './operator-portal-styles';
import { PortalTopbarActions } from './portal-topbar-actions';
import { StudioSelector } from './studio-selector';

export interface PortalMobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  studioName?: string;
  activeView: OperatorView;
  can?: (permission: Permission) => boolean;
  onNavigate: (view: OperatorView) => void;
  activeMemberships: UserMembership[];
  selectedStudioId: string | null;
  effectiveRole?: UserRole | null;
  studioNames: Record<string, string>;
  onSelectStudio: (id: string) => void;
  canManageOrders?: boolean;
  isAcceptingOrders?: boolean;
  ordersToggleLoading?: boolean;
  onToggleOrders?: () => void;
  canPair?: boolean;
  isBound?: boolean;
  onPairClick?: () => void;
  isPlatformAdmin?: boolean;
  onNavigateAdmin?: () => void;
  onSignOut: () => void;
  signingOut?: boolean;
}

export function PortalMobileDrawer(props: PortalMobileDrawerProps) {
  const { isOpen, onClose, studioName, activeView, can, onNavigate } = props;
  const { handleBackdropClick } = useDialog({ isOpen, onClose, dialogId: 'portal-mobile-drawer' });
  const online = useOnlineStatus();
  if (!isOpen) return null;

  const visibleTabs = getVisiblePortalTabs(can);
  const showMenu = Boolean(props.selectedStudioId && props.selectedStudioId !== 'platform_scope');
  const studioCount = props.activeMemberships.filter(
    (m) => m.studioId && m.studioId !== 'platform_scope'
  ).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shop Portal Navigation"
      className="portal-drawer-overlay"
      onClick={handleBackdropClick}
    >
      <div className="portal-drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="portal-drawer-pane" onClick={(e) => e.stopPropagation()}>
        <div className="portal-drawer-header">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
              {studioName || 'SnapPrint Portal'}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Shop Portal Menu</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="dialog-close-btn"
          >
            ✕
          </button>
        </div>

        {studioCount > 1 && (
          <div style={{ marginBottom: '0.75rem' }}>
            <StudioSelector
              activeMemberships={props.activeMemberships}
              selectedStudioId={props.selectedStudioId}
              onSelectStudio={(id) => {
                props.onSelectStudio(id);
                onClose();
              }}
              effectiveRole={props.effectiveRole}
              studioNames={props.studioNames}
            />
          </div>
        )}

        {showMenu && (
          <nav aria-label="Mobile Shop Menu" className="portal-drawer-nav">
            {visibleTabs.map((tab) => {
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  className={`portal-drawer-item${active ? ' portal-drawer-item--active' : ''}`}
                  onClick={() => {
                    onNavigate(tab.id);
                    onClose();
                  }}
                >
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        <div className="portal-drawer-footer">
          {props.isPlatformAdmin && (
            <a
              href="/admin"
              onClick={(e) => {
                if (props.onNavigateAdmin) {
                  e.preventDefault();
                  onClose();
                  props.onNavigateAdmin();
                }
              }}
              className="portal-download-btn"
              style={{ color: '#0369a1' }}
            >
              Admin Workspace
            </a>
          )}
          <PortalTopbarActions
            canPair={Boolean(props.canPair)}
            isBound={props.isBound}
            onPairClick={() => (onClose(), props.onPairClick?.())}
            onSignOut={() => (onClose(), props.onSignOut())}
            signingOut={Boolean(props.signingOut)}
            isAcceptingOrders={props.isAcceptingOrders}
            ordersToggleLoading={props.ordersToggleLoading}
            isOffline={!online}
            onToggleOrders={
              props.canManageOrders && props.onToggleOrders
                ? () => (props.onToggleOrders?.(), onClose())
                : undefined
            }
          />
        </div>
      </aside>
    </div>
  );
}
