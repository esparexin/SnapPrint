'use client';

import React from 'react';
import { PlatformStudioDetailsResponse } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';
import { AdminTenantDeviceList } from './admin-tenant-device-list';

interface AdminTenantFleetSectionProps {
  printers: PlatformStudioDetailsResponse['printers'];
  devices: PlatformStudioDetailsResponse['devices'];
  studioId?: string;
  onConfigurePrinters?: (studioId: string) => void;
}

export function AdminTenantFleetSection({
  printers,
  devices,
  studioId,
  onConfigurePrinters,
}: AdminTenantFleetSectionProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.5rem',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: '#334155', margin: 0 }}>
            Configured Fleet Printers ({printers.length})
          </h4>
          {studioId && onConfigurePrinters && (
            <button
              type="button"
              onClick={() => onConfigurePrinters(studioId)}
              className="admin-btn admin-btn--sm admin-btn--info"
            >
              Manage Printers &amp; Pricing
            </button>
          )}
        </div>
        {printers.length === 0 ? (
          <p style={{ fontSize: '0.8125rem', color: '#94a3b8', fontStyle: 'italic', margin: 0 }}>
            No physical printers discovered or enrolled.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {printers.map((p) => (
              <div
                key={p.id}
                style={{
                  padding: '0.625rem 0.75rem',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                }}
              >
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <strong style={{ color: '#0f172a' }}>{p.name}</strong>
                  <span
                    className={`admin-badge ${
                      p.status === 'online' || p.status === 'idle'
                        ? 'admin-badge--success'
                        : 'admin-badge--danger'
                    }`}
                    style={{
                      backgroundColor:
                        p.status === 'online' || p.status === 'idle' ? '#ecfdf5' : '#fef2f2',
                    }}
                  >
                    {p.status}
                  </span>
                </div>
                <div style={{ color: '#64748b', fontSize: '0.75rem', marginTop: '0.25rem' }}>
                  Driver: {p.driverName} | Color: {p.isColorSupported ? 'Yes' : 'Monochrome'} |
                  Duplex: {p.duplexSupport === 'supported' ? 'Yes' : 'Single-sided'} | Sizes:{' '}
                  {p.supportedPaperSizes
                    .map((s) => resolveFormatLabel(s, p.customPaperSizes))
                    .join(', ') || 'Standard'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminTenantDeviceList devices={devices} studioId={studioId} />
    </div>
  );
}
