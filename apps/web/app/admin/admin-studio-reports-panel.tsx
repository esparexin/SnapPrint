'use client';

import React from 'react';
import { formatCurrencyMinor } from '@snapprint/domain';
import { FormAlert } from '../components/form';
import {
  adminGridStyle,
  adminReportColStyle,
  adminReportRowLineStyle,
} from './admin-printer-styles';
import { AdminStudioReportsCards } from './admin-studio-reports-cards';
import { AdminStudioReportsTables } from './admin-studio-reports-tables';
import { useAdminStudioReports } from './use-admin-studio-reports';

const formatRs = formatCurrencyMinor;

export function AdminStudioReportsPanel({ studioId }: { studioId: string | null }) {
  const { report, orders, jobs, orderSkip, jobSkip, setOrderSkip, setJobSkip, error } =
    useAdminStudioReports(studioId);
  if (error) return <FormAlert variant="error" message={error} />;

  if (!report) {
    return (
      <p style={{ fontSize: '0.875rem', color: 'var(--color-muted)', margin: 0 }}>
        Loading studio print activity report...
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
      <AdminStudioReportsCards report={report} />

      <div style={adminGridStyle(260)}>
        <div className="admin-card admin-card--padded">
          <div className="admin-section-title">Mode &amp; Duplex Breakdown</div>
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

        <div className="admin-card admin-card--padded">
          <div className="admin-section-title">Printer-Wise Print Activity</div>
          {report.byPrinter.length === 0 ? (
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-muted)' }}>
              No printer activity recorded yet.
            </div>
          ) : (
            <div style={adminReportColStyle}>
              {report.byPrinter.map((p) => (
                <div key={p.printerId} style={adminReportRowLineStyle}>
                  <span
                    style={{
                      fontWeight: 600,
                      color: 'var(--color-text)',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {p.printerName}
                  </span>
                  <span style={{ color: '#475569', whiteSpace: 'nowrap' }}>
                    {p.completedJobsCount}/{p.jobsCount} jobs &middot; {p.pagesPrinted} pages
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="admin-card admin-card--padded">
          <div className="admin-section-title">Paper-Size Activity</div>
          {report.byPaperSize.length === 0 ? (
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-muted)' }}>
              No paper-size activity recorded yet.
            </div>
          ) : (
            <div style={adminReportColStyle}>
              {report.byPaperSize.map((s) => (
                <div key={s.paperSize} style={adminReportRowLineStyle}>
                  <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{s.label}</span>
                  <span style={{ color: '#475569', whiteSpace: 'nowrap' }}>
                    {s.pagesPrinted} pages &middot; {formatRs(s.revenueMinor)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AdminStudioReportsTables
        orders={orders}
        orderSkip={orderSkip}
        jobSkip={jobSkip}
        jobs={jobs}
        onLoadOrdersPage={setOrderSkip}
        onLoadJobsPage={setJobSkip}
      />
    </div>
  );
}
