import { CSSProperties } from 'react';
import { OrderPaymentStatus, OrderStatus } from '@snapprint/contracts';

export function formatOrderDateTime(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;

  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const month = months[d.getMonth()];
  const day = d.getDate();
  const year = d.getFullYear();

  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12;
  hours = hours ? hours : 12;

  return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
}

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
  tableResponsive: {
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch',
    width: '100%',
    backgroundColor: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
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
    padding: '10px 12px',
    color: '#475569',
    fontWeight: 700,
    fontSize: '11px',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    whiteSpace: 'nowrap',
  },
  row: {
    borderBottom: '1px solid #f1f5f9',
  },
  td: {
    padding: '8px 12px',
    verticalAlign: 'middle',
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
  orderNumber: { fontWeight: 800, color: '#0f172a', fontSize: '13px' },
  date: { fontSize: '11px', color: '#64748b', marginTop: '2px', whiteSpace: 'nowrap' },
  customer: { fontSize: '11px', color: '#334155', fontWeight: 600, marginTop: '2px' },
  lastEvent: { fontSize: '10px', color: '#94a3b8', marginTop: '2px' },
  total: { fontSize: '13px', fontWeight: 800, color: '#0f172a' },
  sheets: { fontSize: '11px', color: '#64748b', marginTop: '2px' },
  paid: { fontSize: '10px', color: '#16a34a', fontWeight: 600, marginTop: '2px' },
  statusStack: { display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' },
  badge: {
    padding: '2px 7px',
    borderRadius: '4px',
    fontSize: '10px',
    fontWeight: 700,
    whiteSpace: 'nowrap',
  },
};
