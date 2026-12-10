'use client';

import React from 'react';
import { QuoteItemBreakdown } from '@snapprint/contracts';
import { resolveDocumentRetentionDisplay } from '@snapprint/domain';
import { ClockIcon } from './order-queue-icons';

interface DocumentRetentionBadgeProps {
  item: Pick<QuoteItemBreakdown, 'isDeleted' | 'deletionStatus' | 'expiresAt' | 'uploadedAt'>;
  nowMs?: number;
}

export function DocumentRetentionBadge({ item, nowMs }: DocumentRetentionBadgeProps) {
  const display = resolveDocumentRetentionDisplay(item, nowMs);
  if (display.kind === 'none') return null;

  const isWarning = display.kind === 'warning' || display.kind === 'deletion_pending';
  const color = display.kind === 'deleted' ? '#64748b' : isWarning ? '#b45309' : '#475569';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '11.5px',
        fontWeight: isWarning ? 600 : 500,
        color,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
      title={
        display.kind === 'deleted'
          ? 'Document permanently deleted'
          : display.kind === 'deletion_pending'
            ? 'Document retention deadline reached; deletion pending'
            : `Document retention remaining: ${display.label}`
      }
    >
      <span aria-hidden="true" style={{ color: '#94a3b8' }}>
        ·
      </span>
      <ClockIcon size={11} />
      <span>{display.label}</span>
    </span>
  );
}
