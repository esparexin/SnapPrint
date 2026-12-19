'use client';

import React from 'react';
import { PrintQueueJobItem } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';
import { useOnlineStatus } from '../hooks/use-portal-pwa';

interface PrintQueueRowProps {
  job: PrintQueueJobItem;
  busy: boolean;
  onRequeue: (jobId: string) => void;
}

const JOB_LABELS: Record<string, { text: string; bg: string; fg: string }> = {
  pending: { text: 'Queued', bg: '#f0fdf4', fg: '#15803d' },
  processing: { text: 'Printing', bg: '#eff6ff', fg: '#1d4ed8' },
  completed: { text: 'Printed', bg: '#f0fdf4', fg: '#166534' },
  failed: { text: 'Failed', bg: '#fef2f2', fg: '#b91c1c' },
  stalled: { text: 'Stalled', bg: '#fffbeb', fg: '#b45309' },
};

export function PrintQueueRow({ job, busy, onRequeue }: PrintQueueRowProps) {
  const online = useOnlineStatus();
  const requeueDisabled = busy || !online;
  const badge = JOB_LABELS[job.status] || JOB_LABELS.pending;
  const isPaid = job.paymentStatus === 'PAID';
  const canRequeue = job.status === 'failed' || job.status === 'stalled';
  const sizeLabel = resolveFormatLabel(job.paperSize, undefined, job.paperSizeMeta);

  return (
    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
      <td style={{ padding: '10px 16px', fontWeight: 700, color: '#0f172a' }}>
        {job.orderNumber === 'Order Unavailable' ? job.orderNumber : `#${job.orderNumber}`}
        {job.customerName && (
          <div style={{ fontSize: '12px', fontWeight: 400, color: '#64748b' }}>
            {job.customerName}
          </div>
        )}
      </td>
      <td style={{ padding: '10px 12px', color: '#334155' }}>
        <div style={{ fontWeight: 600 }}>{job.filename}</div>
        <div style={{ fontSize: '12px', color: '#64748b' }}>
          {sizeLabel} · {job.colorMode === 'color' ? 'Color' : 'B&W'} · {job.copies}{' '}
          {job.copies === 1 ? 'copy' : 'copies'}
        </div>
        {job.errorMessage && (
          <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '2px' }}>
            {job.errorMessage}
          </div>
        )}
      </td>
      <td style={{ padding: '10px 12px', color: '#0f172a', fontWeight: 500 }}>{job.printerName}</td>
      <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
        <span
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: isPaid ? '#15803d' : '#b45309',
            marginRight: '6px',
          }}
        >
          {isPaid ? 'Paid' : 'Unpaid'}
        </span>
        <span
          style={{
            display: 'inline-block',
            padding: '2px 8px',
            borderRadius: '9999px',
            fontSize: '11px',
            fontWeight: 700,
            backgroundColor: badge.bg,
            color: badge.fg,
          }}
        >
          {badge.text}
        </span>
      </td>
      <td style={{ padding: '10px 16px', textAlign: 'right' }}>
        {canRequeue ? (
          <button
            type="button"
            className="portal-touch-btn"
            onClick={() => onRequeue(job.jobId)}
            disabled={requeueDisabled}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              fontSize: '12px',
              fontWeight: 600,
              color: '#0284c7',
              cursor: busy ? 'wait' : !online ? 'not-allowed' : 'pointer',
              opacity: !online ? 0.6 : 1,
            }}
          >
            {busy ? 'Requeuing...' : 'Requeue'}
          </button>
        ) : (
          <span style={{ fontSize: '12px', color: '#94a3b8' }}>—</span>
        )}
      </td>
    </tr>
  );
}
