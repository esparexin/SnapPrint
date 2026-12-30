'use client';

import React from 'react';
import { AdminStudioPrintReportSummary } from '@snapprint/contracts';
import { formatCurrencyMinor } from '@snapprint/domain';

const formatRs = formatCurrencyMinor;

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
    <div className="admin-kpi-grid admin-kpi-grid--compact">
      {kpis.map((k) => (
        <div key={k.label} className="admin-kpi-card">
          <div className="admin-kpi-title">{k.label}</div>
          <div className="admin-kpi-value">{k.value}</div>
          <p className="admin-kpi-subtext">{k.sub}</p>
        </div>
      ))}
    </div>
  );
}
