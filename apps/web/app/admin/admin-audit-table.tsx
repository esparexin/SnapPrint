'use client';

import React, { useState } from 'react';
import { PlatformAuditEntry } from '@snapprint/contracts';
import { AdminTablePagination } from './admin-table-pagination';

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
        <div className="admin-card-heading">
          <h2 className="admin-card-title">Immutable Audit Trail</h2>
          <p className="admin-card-subtext">
            Recorded platform governance actions, status changes, and operator interventions
          </p>
        </div>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th className="admin-th">Timestamp</th>
              <th className="admin-th">Action</th>
              <th className="admin-th">Actor</th>
              <th className="admin-th">Target</th>
              <th className="admin-th">Reason / Details</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="admin-empty-cell">
                  Loading audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="admin-empty-cell">
                  No audit logs recorded yet.
                </td>
              </tr>
            ) : (
              displayedLogs.map((log) => (
                <tr key={log.id}>
                  <td className="admin-td admin-td--mono">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td
                    className="admin-td admin-td--mono"
                    style={{ fontWeight: 600, color: 'var(--color-primary-dark)' }}
                  >
                    {log.action}
                  </td>
                  <td className="admin-td">
                    {log.actorLabel || (log.actorId === 'system' ? 'System' : 'Unknown Actor')}
                  </td>
                  <td className="admin-td">
                    <span style={{ color: '#94a3b8', textTransform: 'capitalize' }}>
                      {log.targetType.replace(/_/g, ' ')}:
                    </span>{' '}
                    {log.targetLabel || `Unavailable ${log.targetType.replace(/_/g, ' ')}`}
                  </td>
                  <td className="admin-td admin-td--muted">
                    {log.reason ? <span>{log.reason}</span> : <span>None provided</span>}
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
        itemLabel="entries"
        onPageChange={setCurrentPage}
      />
    </section>
  );
}
