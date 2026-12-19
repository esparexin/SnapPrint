'use client';

import React, { useState } from 'react';
import { AgentDevice } from '../../src/printer-client';
import { ConfirmModal } from './confirm-modal';
import { S } from './workstation-fleet-styles';

interface WorkstationFleetSectionProps {
  devices: AgentDevice[];
  loading: boolean;
  onUnbindDevice: (device: AgentDevice) => void;
  onPairAgent: () => void;
  onDeleteDevice?: (deviceId: string) => void;
}

export function WorkstationFleetSection({
  devices,
  loading,
  onUnbindDevice,
  onPairAgent,
  onDeleteDevice,
}: WorkstationFleetSectionProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [deleteTarget, setDeleteTarget] = useState<AgentDevice | null>(null);
  const hasActiveDevice = devices.some((d) => d.status === 'active');
  const activeCount = devices.filter((d) => d.status === 'active' && d.isOnline).length;
  const inactiveCount = devices.filter((d) => d.status !== 'active' || !d.isOnline).length;

  const filteredDevices = devices.filter((d) => {
    if (filter === 'active') return d.status === 'active' && d.isOnline;
    if (filter === 'inactive') return d.status !== 'active' || !d.isOnline;
    return true;
  });

  return (
    <div style={{ marginTop: '16px' }}>
      <div style={S.headerRow}>
        <div>
          <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
            Connected Computers &amp; Workstations
          </h3>
          <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '2px 0 0' }}>
            Workstations hosting physical printers. Unbind old PCs when migrating.
          </p>
        </div>
        {!hasActiveDevice && (
          <button type="button" onClick={onPairAgent} style={S.pairBtn}>
            + Pair Workstation
          </button>
        )}
      </div>

      {!loading && devices.length > 0 && (
        <div style={S.filterBar}>
          {(['all', 'active', 'inactive'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              style={S.filterBtn(filter === st)}
            >
              {st === 'all' ? 'All' : st === 'active' ? 'Active' : 'Inactive'} (
              {st === 'all' ? devices.length : st === 'active' ? activeCount : inactiveCount})
            </button>
          ))}
        </div>
      )}

      {loading && (
        <div
          style={{ padding: '24px 0', textAlign: 'center', color: '#64748b', fontSize: '0.875rem' }}
        >
          Loading workstations...
        </div>
      )}
      {!loading && devices.length === 0 && (
        <div style={S.emptyState}>
          No computers enrolled yet. Click &quot;Pair Workstation&quot; to link your first computer.
        </div>
      )}
      {!loading && devices.length > 0 && filteredDevices.length === 0 && (
        <div style={S.emptyState}>No {filter} workstations found.</div>
      )}
      {!loading && filteredDevices.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {filteredDevices.map((device) => {
            const isUnbound = device.status === 'unbound';
            return (
              <div key={device.deviceId} style={S.cardStyle(isUnbound)}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={S.dot(device.isOnline)} />
                    <strong
                      style={{ fontSize: '0.875rem', color: isUnbound ? '#94a3b8' : '#0f172a' }}
                    >
                      {device.hostname}
                    </strong>
                    <span style={S.pill('#e2e8f0', '#475569')}>{device.osPlatform}</span>
                    {isUnbound && <span style={S.pill('#fee2e2', '#b91c1c')}>Unbound</span>}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Agent v{device.agentVersion} · Last heartbeat:{' '}
                    {new Date(device.lastHeartbeatAt).toLocaleTimeString()}
                  </div>
                </div>
                <div style={S.actionsRow}>
                  {!isUnbound && (
                    <button
                      type="button"
                      onClick={() => onUnbindDevice(device)}
                      style={S.unbindBtn}
                    >
                      Unbind Workstation
                    </button>
                  )}
                  {isUnbound && onDeleteDevice && (
                    <button
                      type="button"
                      aria-label={`Delete workstation ${device.hostname}`}
                      onClick={() => setDeleteTarget(device)}
                      style={S.deleteBtn}
                    >
                      Delete Workstation
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        isNested
        title="Delete Workstation"
        message={deleteTarget ? `Delete workstation "${deleteTarget.hostname}"?` : ''}
        confirmLabel="Delete Workstation"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) onDeleteDevice?.(deleteTarget.deviceId);
          setDeleteTarget(null);
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
