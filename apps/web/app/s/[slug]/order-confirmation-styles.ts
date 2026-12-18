import React from 'react';
import { CustomPaperSizeSummary, OrderRecord } from '@snapprint/contracts';
import { resolveFormatLabel } from './format-size-label';

export function formatPrintSettingsSummary(
  item: OrderRecord['items'][number],
  customSizes?: readonly CustomPaperSizeSummary[]
): string {
  const size = resolveFormatLabel(item.paperSize, customSizes, item.paperSizeLabel);
  const color = item.colorMode === 'color' ? 'Color' : 'B&W';
  const sides = item.sides === 'double_sided' ? 'Duplex' : 'Single-sided';
  const nup = (item.pagesPerSheet ?? 1) > 1 ? ` · ${item.pagesPerSheet}/sheet` : '';
  return `${size} · ${color} · ${sides}${nup}`;
}

export function formatQuantitySummary(item: OrderRecord['items'][number]): string {
  const sheets = `${item.sheetsCount} ${item.sheetsCount === 1 ? 'sheet' : 'sheets'}`;
  return `${item.copies} (${sheets})`;
}

export function formatCurrencyMinor(amountMinor: number): string {
  return `₹${(amountMinor / 100).toFixed(2)}`;
}

export function getOrderStatusLabel(status: string): string {
  if (status === 'submitted') return 'Sent to Shop';
  if (status === 'processing') return 'Printing in Progress';
  if (status === 'ready') return 'Ready for Counter Pickup';
  if (status === 'completed') return 'Completed';
  if (status === 'cancelled') return 'Cancelled';
  return status.toUpperCase();
}

export const filenameWrapStyle: React.CSSProperties = {
  minWidth: 0,
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
  fontWeight: 600,
};

export const itemAmountStyle: React.CSSProperties = {
  fontWeight: 600,
};

export interface PrintDetailRow {
  label: string;
  value: string;
  valueStyle?: React.CSSProperties;
}

export function buildPrintDetailRows(
  item: OrderRecord['items'][number],
  customSizes: readonly CustomPaperSizeSummary[] | undefined,
  includeAmount: boolean
): PrintDetailRow[] {
  const rows: PrintDetailRow[] = [
    { label: 'Document', value: item.filename, valueStyle: filenameWrapStyle },
    { label: 'Print Format', value: formatPrintSettingsSummary(item, customSizes) },
    { label: 'Copies', value: formatQuantitySummary(item) },
  ];
  if (includeAmount) {
    rows.push({
      label: 'Amount',
      value: formatCurrencyMinor(item.subtotalMinor),
      valueStyle: itemAmountStyle,
    });
  }
  return rows;
}
