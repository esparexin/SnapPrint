'use client';

import { OPERATOR_VIEWS, OperatorView } from '../components/operator-portal-styles';
import {
  buildQueryTabUrl,
  createTabRouteStore,
  TabNavGuardRef,
  TabRouteContext,
} from './tab-route-store';

export const DEFAULT_OPERATOR_VIEW: OperatorView = 'orders';
export type PortalNavGuardRef = TabNavGuardRef;
export type PortalRouteContext = TabRouteContext<OperatorView>;

const VALID_VIEWS = new Set<string>(OPERATOR_VIEWS);

export function normalizeOperatorTab(raw: string | null | undefined): OperatorView {
  if (!raw) return DEFAULT_OPERATOR_VIEW;
  const trimmed = raw.trim();
  // Backward-compatible mapping for legacy Profile bookmarks consolidated into Profile & Settings
  if (trimmed === 'user_profile') return 'profile';
  return VALID_VIEWS.has(trimmed) ? (trimmed as OperatorView) : DEFAULT_OPERATOR_VIEW;
}

export function parseOperatorTab(search: string): OperatorView {
  return normalizeOperatorTab(new URLSearchParams(search).get('tab'));
}

export function buildPortalTabUrl(
  pathname: string,
  search: string,
  hash: string,
  nextView: OperatorView
): string {
  return buildQueryTabUrl(pathname, search, hash, nextView);
}

const portalStore = createTabRouteStore<OperatorView>(
  parseOperatorTab,
  DEFAULT_OPERATOR_VIEW,
  '/portal'
);

export const processPortalPopState = portalStore.processPopState;
export const navigatePortalTab = portalStore.navigateTab;
export const subscribePortalTabRoute = portalStore.subscribe;
export const getPortalTabSnapshot = portalStore.getSnapshot;
export const getPortalTabServerSnapshot = portalStore.getServerSnapshot;
export const usePortalTabRoute = portalStore.useTabRoute;
