export type AdminBadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'purple' | 'neutral';

export const ADMIN_BADGE_CLASS: Record<AdminBadgeTone, string> = {
  success: 'admin-badge admin-badge--success',
  warning: 'admin-badge admin-badge--warning',
  danger: 'admin-badge admin-badge--danger',
  info: 'admin-badge admin-badge--info',
  purple: 'admin-badge admin-badge--purple',
  neutral: 'admin-badge admin-badge--neutral',
};

export const STUDIO_STATUS_META: Record<string, { label: string; tone: AdminBadgeTone }> = {
  active: { label: 'Active', tone: 'success' },
  onboarding: { label: 'Onboarding', tone: 'warning' },
  pending_review: { label: 'Pending Review', tone: 'warning' },
  suspended: { label: 'Suspended', tone: 'danger' },
  closed: { label: 'Closed', tone: 'neutral' },
};
