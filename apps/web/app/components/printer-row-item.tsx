'use client';

import React from 'react';
import { CustomPaperSize, PrinterRole } from '@snapprint/contracts';
import { resolveHardwareAlertLabel, resolveHardwareAlertSeverity } from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import { printerCardStyle, printerPill, ROLE_COLORS } from './operator-portal-styles';
import { PrinterBadges } from './printer-badges';

interface PrinterRowItemProps {
  printer: StudioPrinter;
  customSizes?: CustomPaperSize[];
  adminManagedConfig?: boolean;
  isUpdating: boolean;
  onRoleChange: (printerId: string, role: PrinterRole) => void;
  onConfirmDuplex?: (printer: StudioPrinter) => void;
  onDeletePrinter?: (printerId: string) => void;
}

export function PrinterRowItem({
  printer,
  customSizes,
  adminManagedConfig = false,
  isUpdating,
  onRoleChange,
  onConfirmDuplex,
  onDeletePrinter,
}: PrinterRowItemProps) {
  const isOnline = printer.status === 'online';
  const isLocked = adminManagedConfig || Boolean(printer.configLock?.managedByAdmin);
  const roleTheme = ROLE_COLORS[printer.role] || { bg: '#f8fafc', color: '#475569' };

  const handleDelete = () => {
    if (window.confirm(`Remove "${printer.name}" from this studio's printer fleet?`)) {
      onDeletePrinter?.(printer.id);
    }
  };

  return (
    <div style={printerCardStyle}>
      <div style={{ flex: '1 1 240px', minWidth: '240px' }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: isOnline ? '#22c55e' : '#94a3b8',
              display: 'inline-block',
              flexShrink: 0,
            }}
          />
          <strong style={{ fontSize: '0.875rem', color: '#0f172a' }}>{printer.name}</strong>
          {printer.isDefaultOsPrinter && (
            <span style={printerPill('#e0e7ff', '#3730a3')}>OS Default</span>
          )}
          {printer.isOsInstalled === false && (
            <span style={printerPill('#fee2e2', '#991b1b')}>Removed from PC</span>
          )}
          {(printer.telemetry?.pendingQueueCount ?? 0) > 0 && (
            <span style={printerPill('#e0f2fe', '#0369a1')}>
              Spooler: {printer.telemetry?.pendingQueueCount} queued
            </span>
          )}
          {printer.telemetry?.hardwareAlert && printer.telemetry.hardwareAlert !== 'none' && (
            <span
              style={printerPill(
                resolveHardwareAlertSeverity(printer.telemetry.hardwareAlert) === 'error'
                  ? '#fee2e2'
                  : '#fef3c7',
                resolveHardwareAlertSeverity(printer.telemetry.hardwareAlert) === 'error'
                  ? '#991b1b'
                  : '#92400e'
              )}
            >
              {resolveHardwareAlertLabel(printer.telemetry.hardwareAlert)}
            </span>
          )}
        </div>
        <div style={{ fontSize: '0.75rem', color: '#64748b', margin: '4px 0 8px' }}>
          Driver: {printer.driverName} {printer.portName && `· Port: ${printer.portName}`}{' '}
          {printer.deviceId && `· Host: ${printer.deviceId}`}
        </div>
        <PrinterBadges
          printer={printer}
          customSizes={customSizes}
          onConfirmDuplex={isLocked ? undefined : onConfirmDuplex}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
        <label style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>Role:</label>
        <select
          aria-label={`Role for ${printer.name}`}
          value={printer.role}
          disabled={isUpdating || isLocked}
          onChange={(e) => onRoleChange(printer.id, e.target.value as PrinterRole)}
          style={{
            minHeight: '44px',
            padding: '0 10px',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            fontSize: '12px',
            fontWeight: 600,
            backgroundColor: roleTheme.bg,
            color: roleTheme.color,
          }}
        >
          <option value="active_bw">Active B&amp;W (Primary)</option>
          <option value="active_color" disabled={!printer.isColorSupported}>
            {printer.isColorSupported
              ? 'Active Color (Primary)'
              : 'Active Color (Unavailable on B&W)'}
          </option>
          <option value="standby">Standby (Backup)</option>
        </select>
        {onDeletePrinter && (
          <button
            type="button"
            aria-label={`Remove ${printer.name}`}
            disabled={isUpdating || isOnline || isLocked}
            title={
              isLocked
                ? 'Printer fleet is managed by Platform Admin.'
                : isOnline
                  ? 'Active online printers cannot be removed. Unbind workstation first.'
                  : `Remove ${printer.name}`
            }
            onClick={handleDelete}
            style={{
              fontSize: '11px',
              padding: '3px 8px',
              marginTop: '4px',
              borderRadius: '4px',
              border: `1px solid ${isOnline || isLocked ? '#e2e8f0' : '#fecaca'}`,
              backgroundColor: isOnline || isLocked ? '#f8fafc' : '#fff5f5',
              color: isOnline || isLocked ? '#94a3b8' : '#dc2626',
              cursor: isUpdating || isOnline || isLocked ? 'not-allowed' : 'pointer',
              fontWeight: 500,
            }}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
