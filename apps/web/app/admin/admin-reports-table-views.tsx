'use client';

import React from 'react';
import { OrderRecord, PrintJobRecord } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';
import { adminTdStyle, adminThStyle } from './admin-printer-styles';

export function AdminOrdersReportTable({ orders }: { orders: OrderRecord[] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th style={adminThStyle}>Order</th>
          <th style={adminThStyle}>Status</th>
          <th style={adminThStyle}>Payment</th>
          <th style={adminThStyle}>Sheets</th>
          <th style={adminThStyle}>Charges</th>
          <th style={adminThStyle}>Paid</th>
          <th style={adminThStyle}>Created</th>
        </tr>
      </thead>
      <tbody>
        {orders.length === 0 ? (
          <tr>
            <td colSpan={7} style={{ ...adminTdStyle, color: '#64748b' }}>
              No orders recorded for this studio.
            </td>
          </tr>
        ) : (
          orders.map((o) => (
            <tr key={o.orderId}>
              <td style={adminTdStyle}>
                <strong>{o.orderNumber}</strong>
              </td>
              <td style={adminTdStyle}>{o.status}</td>
              <td style={adminTdStyle}>{o.paymentStatus || 'UNPAID'}</td>
              <td style={adminTdStyle}>{o.totalSheets}</td>
              <td style={adminTdStyle}>₹{(o.totalAmountMinor / 100).toFixed(2)}</td>
              <td style={adminTdStyle}>₹{((o.paidAmountMinor ?? 0) / 100).toFixed(2)}</td>
              <td style={adminTdStyle}>{new Date(o.createdAt).toLocaleDateString()}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

export function AdminJobsReportTable({ jobs }: { jobs: PrintJobRecord[] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th style={adminThStyle}>File</th>
          <th style={adminThStyle}>Printer</th>
          <th style={adminThStyle}>Paper</th>
          <th style={adminThStyle}>Mode</th>
          <th style={adminThStyle}>Status</th>
          <th style={adminThStyle}>Pages</th>
          <th style={adminThStyle}>Created</th>
        </tr>
      </thead>
      <tbody>
        {jobs.length === 0 ? (
          <tr>
            <td colSpan={7} style={{ ...adminTdStyle, color: '#64748b' }}>
              No print jobs recorded for this studio.
            </td>
          </tr>
        ) : (
          jobs.map((j) => (
            <tr key={j.jobId}>
              <td style={adminTdStyle}>{j.filename}</td>
              <td style={adminTdStyle}>{j.printerName}</td>
              <td style={adminTdStyle}>
                {resolveFormatLabel(j.paperSize, undefined, j.paperSizeMeta)}
              </td>
              <td style={adminTdStyle}>
                {j.colorMode === 'color' ? 'Color' : 'B&W'} /{' '}
                {j.sides === 'double' ? 'Duplex' : 'Single'}
              </td>
              <td style={adminTdStyle}>{j.status}</td>
              <td style={adminTdStyle}>{j.pagesPrinted ?? j.totalPages ?? j.copies}</td>
              <td style={adminTdStyle}>{new Date(j.createdAt).toLocaleDateString()}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
