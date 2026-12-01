'use client';

import React from 'react';
import { AdminStudioPrintReportSummary, OrderRecord, PrintJobRecord } from '@snapprint/contracts';
import {
  adminCardStyle,
  adminGridStyle,
  adminReportColStyle,
  adminReportRowLineStyle,
  adminSectionTitleStyle,
} from './admin-printer-styles';
import { AdminStudioReportsCards } from './admin-studio-reports-cards';
import { AdminStudioReportsTables } from './admin-studio-reports-tables';

interface AdminStudioReportsPanelProps {
  report: AdminStudioPrintReportSummary | null;
  orders: { items: OrderRecord[]; total: number };
  jobs: { items: PrintJobRecord[]; total: number };
  onLoadOrdersPage: (skip: number) => Promise<void>;
  onLoadJobsPage: (skip: number) => Promise<void>;
}

const formatRs = (minor: number) => `₹${(minor / 100).toFixed(2)}`;

export function AdminStudioReportsPanel({
  report,
  orders,
  jobs,
  onLoadOrdersPage,
  onLoadJobsPage,
}: AdminStudioReportsPanelProps) {
  if (!report) {
    return (
      <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
        Loading studio print activity report...
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <AdminStudioReportsCards report={report} />

      <div style={adminGridStyle(260)}>
        <div style={adminCardStyle}>
          <div style={adminSectionTitleStyle}>Mode &amp; Duplex Breakdown</div>
          <div style={adminReportColStyle}>
            <div>
              Monochrome Jobs: <strong>{report.pages.bwJobs}</strong> ({report.pages.bwPages} pages)
            </div>
            <div>
              Color Jobs: <strong>{report.pages.colorJobs}</strong> ({report.pages.colorPages}{' '}
              pages)
            </div>
            <div>
              Single-Sided Jobs: <strong>{report.pages.singleSidedJobs}</strong> (
              {report.pages.singleSidedPages} pages)
            </div>
            <div>
              Duplex Jobs: <strong>{report.pages.duplexJobs}</strong> ({report.pages.duplexSheets}{' '}
              sheets)
            </div>
          </div>
        </div>

        <div style={adminCardStyle}>
          <div style={adminSectionTitleStyle}>Printer-Wise Print Activity</div>
          {report.byPrinter.length === 0 ? (
            <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>
              No printer activity recorded yet.
            </div>
          ) : (
            <div style={adminReportColStyle}>
              {report.byPrinter.map((p) => (
                <div key={p.printerId} style={adminReportRowLineStyle}>
                  <span style={{ fontWeight: 600, color: '#0f172a', overflowWrap: 'anywhere' }}>
                    {p.printerName}
                  </span>
                  <span style={{ color: '#475569', whiteSpace: 'nowrap' }}>
                    {p.completedJobsCount}/{p.jobsCount} jobs &bull; {p.pagesPrinted} pages
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={adminCardStyle}>
          <div style={adminSectionTitleStyle}>Paper-Size Activity</div>
          {report.byPaperSize.length === 0 ? (
            <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>
              No paper-size activity recorded yet.
            </div>
          ) : (
            <div style={adminReportColStyle}>
              {report.byPaperSize.map((s) => (
                <div key={s.paperSize} style={adminReportRowLineStyle}>
                  <span style={{ fontWeight: 600, color: '#0f172a' }}>{s.label}</span>
                  <span style={{ color: '#475569', whiteSpace: 'nowrap' }}>
                    {s.pagesPrinted} pages &bull; {formatRs(s.revenueMinor)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AdminStudioReportsTables
        orders={orders}
        jobs={jobs}
        onLoadOrdersPage={onLoadOrdersPage}
        onLoadJobsPage={onLoadJobsPage}
      />
    </div>
  );
}
