import { CSSProperties } from 'react';
import {
  PlatformStudioItem,
  SortDirection,
  SubscriptionPlanDefinition,
  SubscriptionSortColumn,
} from '@snapprint/contracts';
import { formatSubscriptionDaysRemaining, resolveSubscriptionPlanLabel } from '@snapprint/domain';
import { TierCounts } from './admin-subscription-tier-cards';

export type { SortDirection, SubscriptionSortColumn };

export function formatPlanLabel(plan?: string, catalog?: SubscriptionPlanDefinition[]): string {
  return resolveSubscriptionPlanLabel(plan, catalog);
}

export function formatPlanCategory(plan?: string): 'free' | 'paid' | 'none' {
  if (!plan) return 'none';
  return plan === 'free' ? 'free' : 'paid';
}

export function formatDaysRemaining(expiresAt?: string, isActive = false): string {
  return formatSubscriptionDaysRemaining(expiresAt, isActive);
}

export type SubscriptionBadgeState = 'active' | 'expired' | 'none';

export function getSubscriptionStatusLabel(sub?: { status: string } | null): string {
  if (!sub) return 'Not Enrolled';
  return sub.status === 'active' ? 'Active' : 'Expired';
}

export function getSubscriptionBadgeStyle(state: SubscriptionBadgeState | boolean): CSSProperties {
  if (state === 'none') {
    return {
      fontSize: '0.7rem',
      fontWeight: 600,
      padding: '0.125rem 0.45rem',
      borderRadius: '9999px',
      backgroundColor: '#f1f5f9',
      color: '#475569',
      border: '1px solid #cbd5e1',
    };
  }
  const isActive = state === true || state === 'active';
  return {
    fontSize: '0.7rem',
    fontWeight: 600,
    padding: '0.125rem 0.45rem',
    borderRadius: '9999px',
    backgroundColor: isActive ? '#ecfdf5' : '#fef2f2',
    color: isActive ? '#065f46' : '#991b1b',
    border: `1px solid ${isActive ? '#a7f3d0' : '#fecaca'}`,
  };
}

export function computeTierCounts(studios: PlatformStudioItem[]): TierCounts {
  const c: TierCounts = {
    total: studios.length,
    active: 0,
    free: 0,
    paid: 0,
    expired: 0,
    none: 0,
  };
  for (const s of studios) {
    if (!s.subscription) {
      c.none++;
      continue;
    }
    const p = s.subscription.plan;
    if (s.subscription.status === 'active') {
      c.active++;
      if (p === 'free') c.free++;
      else c.paid++;
    } else {
      c.expired++;
    }
  }
  return c;
}

export function filterStudiosByPlan(
  studios: PlatformStudioItem[],
  query: string,
  planFilter: string
): PlatformStudioItem[] {
  const q = query.toLowerCase();
  return studios.filter((s) => {
    const matchQ = !query || s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q);
    const sub = s.subscription;
    const isAct = sub?.status === 'active';
    const p = sub?.plan;
    let matchP = true;
    if (planFilter === 'active') matchP = isAct;
    else if (planFilter === 'none') matchP = !sub;
    else if (planFilter === 'free') matchP = p === 'free' && isAct;
    else if (planFilter === 'paid') matchP = Boolean(sub) && p !== 'free' && isAct;
    else if (planFilter === 'expired') matchP = sub?.status === 'expired';
    return matchQ && matchP;
  });
}

export interface SubscriptionColumnConfig {
  key: SubscriptionSortColumn;
  label: string;
}

export const SUBSCRIPTION_COLUMNS: SubscriptionColumnConfig[] = [
  { key: 'studio', label: 'Studio' },
  { key: 'category', label: 'Category' },
  { key: 'plan', label: 'Plan Details' },
  { key: 'startsAt', label: 'Plan Date' },
  { key: 'expiresAt', label: 'Expires At' },
  { key: 'remaining', label: 'Remaining' },
];

export function sortStudios(
  studios: PlatformStudioItem[],
  column: SubscriptionSortColumn,
  direction: SortDirection
): PlatformStudioItem[] {
  const mult = direction === 'asc' ? 1 : -1;
  return [...studios].sort((a, b) => {
    if (column === 'studio') return mult * a.name.localeCompare(b.name);
    if (column === 'category') {
      return (
        mult *
        formatPlanCategory(a.subscription?.plan).localeCompare(
          formatPlanCategory(b.subscription?.plan)
        )
      );
    }
    if (column === 'plan') {
      return (
        mult *
        formatPlanLabel(a.subscription?.plan).localeCompare(formatPlanLabel(b.subscription?.plan))
      );
    }
    if (column === 'startsAt') {
      const tA = a.subscription?.startsAt ? new Date(a.subscription.startsAt).getTime() : 0;
      const tB = b.subscription?.startsAt ? new Date(b.subscription.startsAt).getTime() : 0;
      return mult * (tA - tB);
    }
    if (column === 'expiresAt' || column === 'remaining') {
      const tA = a.subscription?.expiresAt ? new Date(a.subscription.expiresAt).getTime() : 0;
      const tB = b.subscription?.expiresAt ? new Date(b.subscription.expiresAt).getTime() : 0;
      return mult * (tA - tB);
    }
    return 0;
  });
}
