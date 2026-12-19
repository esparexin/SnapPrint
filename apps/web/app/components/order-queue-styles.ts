import { CSSProperties } from 'react';
import { OrderPaymentStatus, OrderStatus } from '@snapprint/contracts';

export { formatOrderDateTime } from '../../src/format-order-date';

export const statusColors: Record<OrderStatus, { bg: string; text: string }> = {
  submitted: { bg: '#f1f5f9', text: '#475569' },
  processing: { bg: '#e0f2fe', text: '#0369a1' },
  ready: { bg: '#fef3c7', text: '#92400e' },
  completed: { bg: '#dcfce7', text: '#166534' },
  cancelled: { bg: '#fee2e2', text: '#991b1b' },
};

export const paymentColors: Record<OrderPaymentStatus, { bg: string; text: string }> = {
  PAID: { bg: '#dcfce7', text: '#166534' },
  PARTIALLY_PAID: { bg: '#e0f2fe', text: '#0369a1' },
  UNPAID: { bg: '#fee2e2', text: '#991b1b' },
  PAYMENT_FAILED: { bg: '#fef2f2', text: '#b91c1c' },
  REFUNDED: { bg: '#ede9fe', text: '#5b21b6' },
};

export const orderTableStyles: Record<string, CSSProperties> = {
  headerActionsWrap: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '8px',
    minWidth: 0,
    maxWidth: '100%',
  },
  tableResponsive: {
    width: '100%',
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
    fontSize: '12px',
  },
  headerRow: {
    backgroundColor: '#f8fafc',
    borderBottom: '1px solid #e2e8f0',
  },
  th: {
    padding: '10px 10px',
    color: '#475569',
    fontWeight: 600,
    fontSize: '11px',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    whiteSpace: 'nowrap',
    textAlign: 'left',
    verticalAlign: 'middle',
  },
  row: {
    borderBottom: '1px solid #f1f5f9',
  },
  actionsRow: {
    display: 'flex',
    gap: '6px',
    flexWrap: 'nowrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  td: {
    padding: '10px 10px',
    verticalAlign: 'top',
    textAlign: 'left',
  },
  dismissBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: '14px',
    minHeight: '44px',
    minWidth: '44px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBase: {
    padding: '12px 14px',
    borderRadius: '6px',
    marginBottom: '16px',
    fontSize: '13px',
    fontWeight: 500,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
};

export const orderItemStyles: Record<string, CSSProperties> = {
  orderNumber: { fontWeight: 600, color: '#0f172a', fontSize: '12px' },
  date: { fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' },
  customer: { fontSize: '11px', color: '#334155', fontWeight: 500 },
  lastEvent: { fontSize: '10px', color: '#94a3b8' },
  total: {
    fontSize: '12px',
    fontWeight: 600,
    color: '#0f172a',
    fontVariantNumeric: 'tabular-nums',
  },
  sheets: { fontSize: '11px', color: '#64748b', marginTop: '2px' },
  paid: { fontSize: '10px', color: '#16a34a', fontWeight: 500 },
  statusStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
    alignItems: 'flex-start',
  },
  badge: {
    padding: '1px 6px',
    borderRadius: '4px',
    fontSize: '10px',
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
};

export const orderQueueActionBtn = {
  minHeight: '32px',
  padding: '3px 8px',
  color: '#fff',
  border: 'none',
  borderRadius: '4px',
  fontSize: '11px',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  whiteSpace: 'nowrap',
} as const;

export function getOrderQueueBtnStyle(
  bg: string,
  disabledBg: string,
  updating: boolean
): CSSProperties {
  return {
    ...orderQueueActionBtn,
    backgroundColor: updating ? disabledBg : bg,
    cursor: updating ? 'not-allowed' : 'pointer',
    opacity: updating ? 0.75 : 1,
  };
}
