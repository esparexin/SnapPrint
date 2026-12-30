import { buildQueryTabUrl } from '../hooks/tab-route-store';

export const ADMIN_TABS = [
  'overview',
  'printers_pricing',
  'subscriptions',
  'plans',
  'users',
  'deleted_users',
  'audit',
] as const;

export type AdminTabType = (typeof ADMIN_TABS)[number];

export const DEFAULT_ADMIN_TAB: AdminTabType = 'overview';

const VALID_ADMIN_TABS = new Set<string>(ADMIN_TABS);

export function normalizeAdminTab(raw: string | null | undefined): AdminTabType {
  if (!raw) return DEFAULT_ADMIN_TAB;
  const trimmed = raw.trim();
  // Backward-compatible mapping for consolidated Tenants Directory bookmarks
  if (trimmed === 'studios') return 'overview';
  return VALID_ADMIN_TABS.has(trimmed) ? (trimmed as AdminTabType) : DEFAULT_ADMIN_TAB;
}

export function parseAdminTab(search: string): AdminTabType {
  return normalizeAdminTab(new URLSearchParams(search).get('tab'));
}

export function buildAdminTabUrl(
  pathname: string,
  search: string,
  hash: string,
  nextTab: AdminTabType
): string {
  return buildQueryTabUrl(pathname, search, hash, nextTab);
}

export function getTabFetchRequirements(tab: AdminTabType) {
  return {
    needsMetrics: tab === 'overview',
    needsStudios: tab === 'overview',
    needsStudioOptions: tab === 'printers_pricing',
    needsSubscriptions: tab === 'subscriptions',
    needsAudit: tab === 'audit',
    needsUsers: tab === 'users',
  };
}
