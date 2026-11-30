import React from 'react';
import { CustomPaperSizeSummary, OrderRecord } from '@snapprint/contracts';
import { resolveFormatLabel } from './format-size-label';

export function formatItemSummary(
  i: OrderRecord['items'][number],
  customSizes?: readonly CustomPaperSizeSummary[]
): string {
  const size = resolveFormatLabel(i.paperSize, customSizes);
  const color = i.colorMode === 'color' ? 'Color' : 'B&W';
  const sides = i.sides === 'double_sided' ? 'Duplex' : 'Single-sided';
  return `(${size}, ${color}, ${sides}, ${i.sheetsCount} sheets × ${i.copies})`;
}

export function getOrderStatusLabel(status: string): string {
  if (status === 'processing') return 'Printing in Progress';
  if (status === 'ready') return 'Ready for Counter Pickup';
  return status.toUpperCase();
}

export const confirmationStyles = {
  card: {
    padding: '32px 20px',
    backgroundColor: '#ffffff',
    border: '1px solid #bbf7d0',
    borderRadius: '16px',
    textAlign: 'center',
    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
  } as React.CSSProperties,
  iconWrapper: {
    width: '44px',
    height: '44px',
    borderRadius: '50%',
    backgroundColor: '#dcfce7',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#16a34a',
  } as React.CSSProperties,
  orderBox: {
    display: 'inline-block',
    padding: '16px 32px',
    backgroundColor: '#f0fdf4',
    border: '2px dashed #86efac',
    borderRadius: '12px',
    marginBottom: '24px',
  } as React.CSSProperties,
  manifest: {
    textAlign: 'left',
    backgroundColor: '#f8fafc',
    borderRadius: '8px',
    padding: '16px',
    marginBottom: '24px',
  } as React.CSSProperties,
  counterPickup: {
    padding: '14px',
    backgroundColor: '#eff6ff',
    borderRadius: '8px',
    fontSize: '13px',
    color: '#1e40af',
    marginBottom: '24px',
    lineHeight: 1.5,
  } as React.CSSProperties,
  itemRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '8px',
    fontSize: '13px',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '6px',
  } as React.CSSProperties,
  totalRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: '12px',
    paddingTop: '8px',
    fontWeight: 800,
    fontSize: '15px',
    color: '#0f172a',
  } as React.CSSProperties,
  btn: {
    padding: '10px 20px',
    backgroundColor: '#0f172a',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
  } as React.CSSProperties,
};
