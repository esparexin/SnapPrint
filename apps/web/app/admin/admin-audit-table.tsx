'use client';

import React, { useState } from 'react';
import { PlatformAuditEntry } from '@snapprint/contracts';
import { AdminTablePagination } from './admin-table-pagination';
import { adminTableStyles } from './admin-table-styles';

export interface AdminAuditTableProps {
  logs: PlatformAuditEntry[];
  loading: boolean;
}

export function AdminAuditTable({ logs, loading }: AdminAuditTableProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;
  const totalPages = Math.max(1, Math.ceil(logs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const displayedLogs = logs.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <section aria-label="Audit Trail" className="admin-card">
      <div className="admin-card-header">
        <div>
          <h2 className="admin-card-title">Immutable Audit Trail</h2>
          <p className="admin-card-subtext">
            Recorded platform governance actions, status changes, and operator interventions
          </p>
        </div>
      </div>

      <div className="admin-table-wrap">
        <table style={adminTableStyles.table}>
          <thead style={adminTableStyles.thead}>
            <tr>
              <th style={adminTableStyles.th}>Timestamp</th>
              <th style={adminTableStyles.th}>Action</th>
              <th style={adminTableStyles.th}>Actor</th>
              <th style={adminTableStyles.th}>Target</th>
              <th style={adminTableStyles.th}>Reason / Details</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} style={adminTableStyles.emptyCell}>
                  Loading audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} style={adminTableStyles.emptyCell}>
                  No audit logs recorded yet.
                </td>
              </tr>
            ) : (
              displayedLogs.map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={adminTableStyles.tdMono}>
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td
                    style={{
                      ...adminTableStyles.td,
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      color: '#0369a1',
                      fontFamily: 'monospace',
                    }}
                  >
                    {log.action}
                  </td>
                  <td style={adminTableStyles.td}>
                    {log.actorLabel || (log.actorId === 'system' ? 'System' : 'Unknown Actor')}
                  </td>
                  <td style={adminTableStyles.td}>
                    <span style={{ color: '#94a3b8', textTransform: 'capitalize' }}>
                      {log.targetType.replace(/_/g, ' ')}:
                    </span>{' '}
                    {log.targetLabel || `Unavailable ${log.targetType.replace(/_/g, ' ')}`}
                  </td>
                  <td style={{ ...adminTableStyles.td, fontSize: '0.75rem', color: '#475569' }}>
                    {log.reason ? (
                      <span>{log.reason}</span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>None provided</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <AdminTablePagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={logs.length}
        onPageChange={setCurrentPage}
      />
    </section>
  );
}
