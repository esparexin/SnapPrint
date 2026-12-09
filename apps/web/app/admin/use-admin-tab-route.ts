'use client';

import { useRef } from 'react';
import { createTabRouteStore, TabNavGuardRef } from '../hooks/tab-route-store';
import { AdminTabType, DEFAULT_ADMIN_TAB, parseAdminTab } from './admin-tab-route';

const adminStore = createTabRouteStore<AdminTabType>(parseAdminTab, DEFAULT_ADMIN_TAB, '/admin');

export function useAdminTabRoute(navGuardRef?: TabNavGuardRef) {
  const fallbackRef = useRef<((run: () => void) => void) | null>(null);
  const { activeView, pushView } = adminStore.useTabRoute(navGuardRef ?? fallbackRef);
  return { activeTab: activeView, setActiveTab: pushView };
}
