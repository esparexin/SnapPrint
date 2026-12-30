'use client';

import React, { useState } from 'react';
import { PlatformAuditEntry } from '@snapprint/contracts';
import { AdminSearchInput } from './admin-search-input';
import { AdminTablePagination } from './admin-table-pagination';

export interface AdminAuditTableProps {
  logs: PlatformAuditEntry[];
  loading: boolean;
  page?: number;
  totalPages?: number;
  totalLogs?: number;
  searchTerm?: string;
  onSearchChange?: (search: string) => void;
  onPageChange?: (page: number) => void;
}

export function AdminAuditTable({
  logs,
  loading,
  page,
  totalPages: serverTotalPages,
  totalLogs,
  searchTerm = '',
  onSearchChange,
  onPageChange,
}: AdminAuditTableProps) {
  const [localPage, setLocalPage] = useState(1);
  const isServerPaginated = onPageChange !== undefined && page !== undefined;
  const pageSize = 15;
  const totalPages = isServerPaginated
    ? Math.max(1, serverTotalPages ?? 1)
    : Math.max(1, Math.ceil(logs.length / pageSize));
  const currentPage = isServerPaginated ? page : Math.min(localPage, totalPages);
  const displayedLogs = isServerPaginated
    ? logs
    : logs.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <section aria-label="Audit Trail" className="admin-card">
      <div className="admin-card-header">
        <div className="admin-card-heading">
          <h2 className="admin-card-title">Immutable Audit Trail</h2>
          <p className="admin-card-subtext">
            Recorded platform governance actions, status changes, and operator interventions
          </p>
        </div>
        {onSearchChange && (
          <div className="admin-filter-row">
            <AdminSearchInput
              ariaLabel="Search audit logs"
              placeholder="Search action, target, or reason..."
              value={searchTerm}
              onChange={onSearchChange}
            />
          </div>
        )}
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
            {loading && displayedLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="admin-empty-cell">
                  Loading audit logs...
                </td>
              </tr>
            ) : displayedLogs.length === 0 ? (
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
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalLogs ?? logs.length}
        itemLabel="entries"
        onPageChange={onPageChange ?? setLocalPage}
      />
    </section>
  );
}
