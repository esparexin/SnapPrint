import { CSSProperties } from 'react';

export const adminTableStyles: Record<string, CSSProperties> = {
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
    fontSize: '0.8125rem',
  },
  thead: {
    backgroundColor: '#f8fafc',
    borderBottom: '1px solid #e2e8f0',
  },
  th: {
    padding: '0.5625rem 0.75rem',
    fontSize: '0.6875rem',
    fontWeight: 700,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    whiteSpace: 'nowrap',
  },
  thRight: {
    padding: '0.5625rem 0.75rem',
    fontSize: '0.6875rem',
    fontWeight: 700,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    textAlign: 'right',
    whiteSpace: 'nowrap',
  },
  td: {
    padding: '0.5625rem 0.75rem',
    borderBottom: '1px solid #f1f5f9',
    verticalAlign: 'middle',
  },
  tdBold: {
    padding: '0.5625rem 0.75rem',
    borderBottom: '1px solid #f1f5f9',
    fontWeight: 600,
    color: 'var(--color-text)',
    verticalAlign: 'middle',
  },
  tdMuted: {
    padding: '0.5625rem 0.75rem',
    borderBottom: '1px solid #f1f5f9',
    fontSize: '0.75rem',
    color: 'var(--color-muted)',
    verticalAlign: 'middle',
  },
  tdContact: {
    padding: '0.5625rem 0.75rem',
    borderBottom: '1px solid #f1f5f9',
    fontSize: '0.75rem',
    verticalAlign: 'middle',
  },
  tdRight: {
    padding: '0.5625rem 0.75rem',
    borderBottom: '1px solid #f1f5f9',
    textAlign: 'right',
    verticalAlign: 'middle',
  },
  tdMono: {
    padding: '0.5625rem 0.75rem',
    borderBottom: '1px solid #f1f5f9',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    fontSize: '0.75rem',
    color: 'var(--color-muted)',
    whiteSpace: 'nowrap',
    verticalAlign: 'middle',
  },
  emptyCell: {
    padding: '1.75rem 1rem',
    textAlign: 'center',
    color: 'var(--color-muted)',
    fontSize: '0.8125rem',
  },
  kpiHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
    marginBottom: '0.2rem',
  },
  kpiTitle: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: 'var(--color-muted)',
  },
  kpiValue: {
    fontSize: '1.25rem',
    fontWeight: 700,
    color: 'var(--color-text)',
    lineHeight: 1.2,
    margin: '0.1rem 0',
  },
  kpiSubtext: {
    fontSize: '0.75rem',
    color: 'var(--color-muted)',
    margin: 0,
  },
};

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
