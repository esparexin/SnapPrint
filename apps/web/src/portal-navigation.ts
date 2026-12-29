import type { Permission } from '@snapprint/contracts';
import type { OperatorView } from '../app/components/operator-portal-styles';

export interface PortalNavItem {
  id: OperatorView;
  label: string;
  permission?: Permission;
}

export const SHOP_MENU_TABS: PortalNavItem[] = [
  { id: 'orders', label: 'Orders', permission: 'view_orders' },
  { id: 'printer_setup', label: 'Printers', permission: 'manage_printers' },
  { id: 'qr', label: 'QR Stand', permission: 'view_orders' },
  { id: 'payment', label: 'Payments', permission: 'manage_studio' },
  { id: 'subscription', label: 'Subscription', permission: 'manage_studio' },
  { id: 'staff', label: 'Staff', permission: 'manage_staff' },
  { id: 'profile', label: 'Profile & Settings' },
  { id: 'setup', label: 'Setup Guide', permission: 'manage_studio' },
];

export function isPortalViewAuthorized(
  view: OperatorView,
  can?: (permission: Permission) => boolean
): boolean {
  if (!can) return true;
  const tab = SHOP_MENU_TABS.find((item) => item.id === view);
  if (!tab?.permission) return true;
  return can(tab.permission);
}

export function getVisiblePortalTabs(can?: (permission: Permission) => boolean): PortalNavItem[] {
  if (!can) return SHOP_MENU_TABS;
  return SHOP_MENU_TABS.filter((tab) => !tab.permission || can(tab.permission));
}

export interface ResolvePortalViewOptions {
  allowStandaloneSetup?: boolean;
}

export function resolveAuthorizedPortalView(
  view: OperatorView,
  can?: (permission: Permission) => boolean,
  options?: ResolvePortalViewOptions
): OperatorView {
  if (view === 'setup' && options?.allowStandaloneSetup) return 'setup';
  if (isPortalViewAuthorized(view, can)) return view;
  const visible = getVisiblePortalTabs(can);
  return visible[0]?.id ?? 'profile';
}
