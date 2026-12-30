'use client';

import React from 'react';
import { UserMembership, UserRole } from '@snapprint/contracts';
import { resolveStudioContextLabel } from '@snapprint/domain';

interface StudioSelectorProps {
  activeMemberships: UserMembership[];
  selectedStudioId: string | null;
  onSelectStudio: (studioId: string) => void;
  effectiveRole?: UserRole | null;
  studioNames?: Record<string, string>;
}

export function formatStudioOptionLabel(
  membership: { studioId?: string | null; studioName?: string | null },
  studioNames: Record<string, string> = {},
  options?: { includeId?: boolean }
): string {
  if (!membership.studioId || membership.studioId === 'platform_scope') {
    return 'Platform Administration';
  }
  const friendlyName = membership.studioName?.trim() || studioNames[membership.studioId]?.trim();
  if (!friendlyName) {
    return resolveStudioContextLabel(membership.studioId, null);
  }
  return options?.includeId ? `${friendlyName} (${membership.studioId})` : friendlyName;
}

export function StudioSelector({
  activeMemberships,
  selectedStudioId,
  onSelectStudio,
  studioNames = {},
}: StudioSelectorProps) {
  const selectable = activeMemberships.filter((m) => m.studioId && m.studioId !== 'platform_scope');
  if (selectable.length <= 1) {
    return null;
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '0.5rem 0.75rem',
        marginBottom: '1rem',
        padding: '0.5rem 0.75rem',
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '0.5rem',
      }}
    >
      <label
        htmlFor="studio-select"
        style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#475569' }}
      >
        Switch Shop:
      </label>
      <select
        id="studio-select"
        value={selectedStudioId || ''}
        title={
          selectedStudioId
            ? formatStudioOptionLabel(
                activeMemberships.find(
                  (m) => (m.studioId || 'platform_scope') === selectedStudioId
                ) ?? { studioId: selectedStudioId },
                studioNames
              )
            : undefined
        }
        onChange={(e) => onSelectStudio(e.target.value)}
        className="sp-control sp-control--compact sp-select"
        style={{ width: 'auto', maxWidth: '100%' }}
      >
        {activeMemberships.map((m) => (
          <option key={m.studioId || 'platform'} value={m.studioId || 'platform_scope'}>
            {formatStudioOptionLabel(m, studioNames)}
          </option>
        ))}
      </select>
    </div>
  );
}
