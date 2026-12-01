'use client';

import React from 'react';
import { AdminStudioPrintReportSummary } from '@snapprint/contracts';
import { adminCardStyle, adminGridStyle } from './admin-printer-styles';

const formatRs = (minor: number) => `₹${(minor / 100).toFixed(2)}`;

export function AdminStudioReportsCards({ report }: { report: AdminStudioPrintReportSummary }) {
  const kpis = [
    {
      label: 'Total Print Jobs',
      value: `${report.jobs.completed} / ${report.jobs.total}`,
      sub: `${report.jobs.failed} failed, ${report.jobs.pending} pending`,
    },
    {
      label: 'Total Pages Printed',
      value: String(report.pages.totalPagesPrinted),
      sub: `${report.pages.totalSheets} physical sheets`,
    },
    {
      label: 'Total Print Charges',
      value: formatRs(report.financials.totalChargesMinor),
      sub: `${report.financials.totalOrdersCount} orders (${report.financials.cancelledOrdersCount} cancelled)`,
    },
    {
      label: 'Total Paid Amount',
      value: formatRs(report.financials.totalPaidMinor),
      sub: `${formatRs(report.financials.refundedMinor)} refunded`,
    },
    {
      label: 'Pending Payments',
      value: formatRs(report.financials.pendingPaymentsMinor),
      sub: 'Outstanding balance',
    },
  ];

  return (
    <div style={adminGridStyle(170)}>
      {kpis.map((k) => (
        <div key={k.label} style={adminCardStyle}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>{k.label}</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
            {k.value}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>{k.sub}</div>
        </div>
      ))}
    </div>
  );
}
