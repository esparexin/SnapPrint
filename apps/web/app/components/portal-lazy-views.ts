'use client';

import dynamic from 'next/dynamic';
import { PortalSectionLoading } from './portal-section-loading';

const loading = () => PortalSectionLoading();

export const PrinterPageSetupView = dynamic(
  () => import('./printer-page-setup-view').then((m) => m.PrinterPageSetupView),
  { ssr: false, loading }
);

export const ProfileSettingsView = dynamic(
  () => import('./profile-settings-view').then((m) => m.ProfileSettingsView),
  { ssr: false, loading }
);

export const SetupWizardModal = dynamic(
  () => import('./setup-wizard-modal').then((m) => m.SetupWizardModal),
  { ssr: false, loading }
);

export const ShopPaymentModal = dynamic(
  () => import('./shop-payment-modal').then((m) => m.ShopPaymentModal),
  { ssr: false, loading }
);

export const StaffManagementModal = dynamic(
  () => import('./staff-management-modal').then((m) => m.StaffManagementModal),
  { ssr: false, loading }
);

export const StudioQrModal = dynamic(
  () => import('./studio-qr-modal').then((m) => m.StudioQrModal),
  { ssr: false, loading }
);

export const StudioSubscriptionModal = dynamic(
  () => import('./studio-subscription-modal').then((m) => m.StudioSubscriptionModal),
  { ssr: false, loading }
);
