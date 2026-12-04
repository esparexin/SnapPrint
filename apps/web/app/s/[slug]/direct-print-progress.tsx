'use client';

import React from 'react';
import { OrderRecord } from '@snapprint/contracts';

export type DirectPrintStageIndex = 0 | 1 | 2 | 3;

export function deriveDirectPrintStage(order: OrderRecord): {
  stageIndex: DirectPrintStageIndex;
  headline: string;
  hasIssue: boolean;
} {
  const s = order.printJobSummary;
  const hasIssue = Boolean(s && (s.failedCount > 0 || s.stalledCount > 0));
  if (order.status === 'ready' || order.status === 'completed') {
    return { stageIndex: 3, headline: 'Printed & Ready for Pickup', hasIssue };
  }
  if (s && s.totalJobs > 0 && s.completedCount === s.totalJobs) {
    return { stageIndex: 3, headline: 'Printed & Ready for Pickup', hasIssue };
  }
  if ((s && s.processingCount > 0) || order.status === 'processing') {
    return { stageIndex: 2, headline: 'Printing at Shop Now', hasIssue };
  }
  if (s && s.pendingCount > 0) {
    return { stageIndex: 1, headline: 'Queued for Printer', hasIssue };
  }
  return { stageIndex: 0, headline: 'Payment Verified — Preparing Print', hasIssue };
}

const STAGES = ['Payment Verified', 'Queued for Printer', 'Printing Now', 'Ready for Pickup'];

export function DirectPrintProgress({ order }: { order: OrderRecord }) {
  if (order.paymentStatus !== 'PAID') {
    return (
      <div className="sf-confirm-pickup-note">
        <strong>Counter Pickup:</strong> Show this receipt at the shop counter to pay and collect
        your printed documents.
      </div>
    );
  }
  const { stageIndex, headline, hasIssue } = deriveDirectPrintStage(order);
  const summary = order.printJobSummary;

  return (
    <div
      style={{
        marginTop: '14px',
        padding: '12px 14px',
        borderRadius: '10px',
        border: `1px solid ${hasIssue ? '#fde68a' : '#bbf7d0'}`,
        backgroundColor: hasIssue ? '#fffbeb' : '#f0fdf4',
      }}
    >
      <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>{headline}</div>
      {summary && (
        <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px' }}>
          {summary.completedCount}/{summary.totalJobs} documents printed
          {summary.processingCount > 0 ? ` · ${summary.processingCount} printing` : ''}
          {summary.pendingCount > 0 ? ` · ${summary.pendingCount} queued` : ''}
        </div>
      )}
      {hasIssue && (
        <div style={{ fontSize: '12px', color: '#b45309', marginTop: '4px', fontWeight: 600 }}>
          Printer needs attention — please check with the shop counter.
        </div>
      )}
      <div style={{ display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap' }}>
        {STAGES.map((label, idx) => {
          const active = idx <= stageIndex;
          return (
            <span
              key={label}
              style={{
                fontSize: '11px',
                fontWeight: active ? 700 : 500,
                padding: '3px 8px',
                borderRadius: '999px',
                backgroundColor: active ? '#15803d' : '#e2e8f0',
                color: active ? '#ffffff' : '#475569',
              }}
            >
              {idx + 1}. {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
