'use client';

import React from 'react';
import { OrderRecord, PrintJobRecord } from '@snapprint/contracts';
import { formatCurrencyMinor, resolveFormatLabel } from '@snapprint/domain';

export function AdminOrdersReportTable({ orders }: { orders: OrderRecord[] }) {
  return (
    <table className="admin-table">
      <thead>
        <tr>
          <th className="admin-th">Order</th>
          <th className="admin-th">Status</th>
          <th className="admin-th">Payment</th>
          <th className="admin-th">Sheets</th>
          <th className="admin-th">Charges</th>
          <th className="admin-th">Paid</th>
          <th className="admin-th">Created</th>
        </tr>
      </thead>
      <tbody>
        {orders.length === 0 ? (
          <tr>
            <td colSpan={7} className="admin-empty-cell">
              No orders recorded for this studio.
            </td>
          </tr>
        ) : (
          orders.map((o) => (
            <tr key={o.orderId}>
              <td className="admin-td admin-td--bold">{o.orderNumber}</td>
              <td className="admin-td">{o.status}</td>
              <td className="admin-td">{o.paymentStatus || 'UNPAID'}</td>
              <td className="admin-td">{o.totalSheets}</td>
              <td className="admin-td">{formatCurrencyMinor(o.totalAmountMinor)}</td>
              <td className="admin-td">{formatCurrencyMinor(o.paidAmountMinor ?? 0)}</td>
              <td className="admin-td admin-td--muted">
                {new Date(o.createdAt).toLocaleDateString()}
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

export function AdminJobsReportTable({ jobs }: { jobs: PrintJobRecord[] }) {
  return (
    <table className="admin-table">
      <thead>
        <tr>
          <th className="admin-th">File</th>
          <th className="admin-th">Printer</th>
          <th className="admin-th">Paper</th>
          <th className="admin-th">Mode</th>
          <th className="admin-th">Status</th>
          <th className="admin-th">Pages</th>
          <th className="admin-th">Created</th>
        </tr>
      </thead>
      <tbody>
        {jobs.length === 0 ? (
          <tr>
            <td colSpan={7} className="admin-empty-cell">
              No print jobs recorded for this studio.
            </td>
          </tr>
        ) : (
          jobs.map((j) => (
            <tr key={j.jobId}>
              <td className="admin-td admin-td--bold">{j.filename}</td>
              <td className="admin-td">{j.printerName}</td>
              <td className="admin-td">
                {resolveFormatLabel(j.paperSize, undefined, j.paperSizeMeta)}
              </td>
              <td className="admin-td">
                {j.colorMode === 'color' ? 'Color' : 'B&W'} /{' '}
                {j.sides === 'double' ? 'Duplex' : 'Single'}
              </td>
              <td className="admin-td">{j.status}</td>
              <td className="admin-td">{j.pagesPrinted ?? j.totalPages ?? j.copies}</td>
              <td className="admin-td admin-td--muted">
                {new Date(j.createdAt).toLocaleDateString()}
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
