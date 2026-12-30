'use client';

import React from 'react';
import { AdminPrinterConfigItem } from '@snapprint/contracts';
import { DisclosurePanel } from '../components/disclosure-panel';

interface AdminPrinterFleetPanelProps {
  printers: AdminPrinterConfigItem[];
  onlineDevices?: number;
  totalDevices?: number;
  selectedPrinterId?: string;
  expandedPrinterIds?: string[];
  dirtyPrinterIds?: ReadonlySet<string>;
  onSelectPrinter?: (id: string) => void;
  onTogglePrinter?: (id: string) => void;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
  renderPrinterConfig?: (printer: AdminPrinterConfigItem) => React.ReactNode;
}

export function AdminPrinterFleetPanel({
  printers,
  onlineDevices,
  totalDevices,
  selectedPrinterId,
  expandedPrinterIds,
  dirtyPrinterIds,
  onSelectPrinter,
  onTogglePrinter,
  onExpandAll,
  onCollapseAll,
  renderPrinterConfig,
}: AdminPrinterFleetPanelProps) {
  const activeSet = new Set(expandedPrinterIds ?? (selectedPrinterId ? [selectedPrinterId] : []));
  const allExpanded = printers.length > 0 && printers.every((p) => activeSet.has(p.id));
  const noneExpanded = activeSet.size === 0;
  const toggleHandler = onTogglePrinter ?? onSelectPrinter ?? (() => {});

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
      <div className="admin-fleet-header">
        <h3 className="admin-section-title" style={{ margin: 0 }}>
          Assigned Printers ({printers.length})
          {totalDevices !== undefined && (
            <span style={{ fontWeight: 500, color: 'var(--color-muted)', marginLeft: '0.5rem' }}>
              &middot; Devices: {onlineDevices ?? 0}/{totalDevices} online
            </span>
          )}
        </h3>
        {printers.length > 0 && (onExpandAll || onCollapseAll) && (
          <div className="admin-fleet-actions">
            {onExpandAll && (
              <button
                type="button"
                disabled={allExpanded}
                onClick={onExpandAll}
                className="admin-btn admin-btn--sm admin-btn--secondary"
              >
                Expand All
              </button>
            )}
            {onCollapseAll && (
              <button
                type="button"
                disabled={noneExpanded}
                onClick={onCollapseAll}
                className="admin-btn admin-btn--sm admin-btn--secondary"
              >
                Collapse All
              </button>
            )}
          </div>
        )}
      </div>

      {printers.length === 0 ? (
        <div
          className="admin-subpanel"
          style={{ borderStyle: 'dashed', fontSize: '0.8125rem', color: 'var(--color-muted)' }}
        >
          No printers registered for this studio yet. Waiting for the Operator&rsquo;s workstation
          agent to register and sync hardware.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
          {printers.map((p) => {
            const expanded = activeSet.has(p.id);
            const isDirty = Boolean(dirtyPrinterIds?.has(p.id));
            const roleLabel = p.role === 'primary' ? 'Primary' : 'Backup';
            const modeLabel = p.isColorSupported ? 'Color' : 'B&W';
            const duplexLabel = p.duplexSupport === 'supported' ? 'Duplex' : 'Single-Sided';
            return (
              <DisclosurePanel
                key={p.id}
                expanded={expanded}
                onToggle={() => toggleHandler(p.id)}
                title={p.name}
                subtitle={`${roleLabel} · ${modeLabel} · ${duplexLabel} · ${p.supportedPaperSizes.length} size(s)`}
                badges={
                  <>
                    {isDirty && <span className="admin-badge admin-badge--warning">Unsaved</span>}
                    <span
                      className={`admin-badge ${
                        p.status === 'online' || p.status === 'busy'
                          ? 'admin-badge--info'
                          : p.status === 'error'
                            ? 'admin-badge--danger'
                            : 'admin-badge--neutral'
                      }`}
                    >
                      {p.status}
                    </span>
                    <span
                      className={`admin-badge ${
                        p.isEnabled ? 'admin-badge--success' : 'admin-badge--danger'
                      }`}
                    >
                      {p.isEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </>
                }
              >
                {renderPrinterConfig?.(p)}
              </DisclosurePanel>
            );
          })}
        </div>
      )}
    </div>
  );
}
