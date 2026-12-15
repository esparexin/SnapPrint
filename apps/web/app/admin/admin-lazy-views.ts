'use client';

import dynamic from 'next/dynamic';
import { PortalSectionLoading } from '../components/portal-section-loading';

const loading = () => PortalSectionLoading();

export const AdminAuditTable = dynamic(
  () => import('./admin-audit-table').then((m) => m.AdminAuditTable),
  { ssr: false, loading }
);

export const AdminDeletedUsersView = dynamic(
  () => import('./admin-deleted-users-view').then((m) => m.AdminDeletedUsersView),
  { ssr: false, loading }
);

export const AdminPlansView = dynamic(
  () => import('./admin-plans-view').then((m) => m.AdminPlansView),
  { ssr: false, loading }
);

export const AdminPortalModals = dynamic(
  () => import('./admin-portal-modals').then((m) => m.AdminPortalModals),
  { ssr: false }
);

export const AdminPrinterPricingView = dynamic(
  () => import('./admin-printer-pricing-view').then((m) => m.AdminPrinterPricingView),
  { ssr: false, loading }
);

export const AdminSubscriptionsView = dynamic(
  () => import('./admin-subscriptions-view').then((m) => m.AdminSubscriptionsView),
  { ssr: false, loading }
);

export const AdminUserTable = dynamic(
  () => import('./admin-user-table').then((m) => m.AdminUserTable),
  { ssr: false, loading }
);
