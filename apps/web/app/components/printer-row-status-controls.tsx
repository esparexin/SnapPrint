'use client';

import React from 'react';
import { PrinterRole } from '@snapprint/contracts';
import { StudioPrinter } from '../../src/printer-client';
import { ROLE_COLORS } from './operator-portal-styles';
import { getPrinterRemoveBtnStyle, getPrinterStatusSelectStyle } from './printer-compact-styles';

interface PrinterRowStatusControlsProps {
  printer: StudioPrinter;
  isOnline: boolean;
  isLocked: boolean;
  isUpdating: boolean;
  onStatusChange?: (printerId: string, value: PrinterRole | 'deactivated') => void;
  onRoleChange?: (printerId: string, role: PrinterRole) => void;
  onDeletePrinter?: (printerId: string) => void;
}

export function PrinterRowStatusControls({
  printer,
  isOnline,
  isLocked,
  isUpdating,
  onStatusChange,
  onRoleChange,
  onDeletePrinter,
}: PrinterRowStatusControlsProps) {
  const isDeactivated = printer.isEnabled === false;
  const statusValue: PrinterRole | 'deactivated' = isDeactivated ? 'deactivated' : printer.role;
  const statusTheme = isDeactivated
    ? { bg: '#fef2f2', color: '#b91c1c' }
    : ROLE_COLORS[printer.role] || { bg: '#f8fafc', color: '#475569' };
  const statusSelectId = `printer-status-${printer.id}`;

  const handleSelectChange = (val: string) => {
    if (onStatusChange) {
      onStatusChange(printer.id, val as PrinterRole | 'deactivated');
    } else if (val !== 'deactivated' && onRoleChange) {
      onRoleChange(printer.id, val as PrinterRole);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
      <label
        htmlFor={statusSelectId}
        style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}
      >
        Status:
      </label>
      <select
        id={statusSelectId}
        aria-label={`Status for ${printer.name}`}
        value={statusValue}
        disabled={isUpdating || isLocked}
        onChange={(e) => handleSelectChange(e.target.value)}
        style={{
          minHeight: '34px',
          ...getPrinterStatusSelectStyle(statusTheme.bg, statusTheme.color),
        }}
      >
        <option value="active_bw">Active B&amp;W (Primary)</option>
        <option value="active_color" disabled={!printer.isColorSupported}>
          {printer.isColorSupported
            ? 'Active Color (Primary)'
            : 'Active Color (Unavailable on B&W)'}
        </option>
        <option value="standby">Standby (Backup)</option>
        <option value="deactivated">Deactivate Printer</option>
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
          onClick={() => {
            if (window.confirm(`Remove "${printer.name}" from this studio's printer fleet?`)) {
              onDeletePrinter(printer.id);
            }
          }}
          style={getPrinterRemoveBtnStyle(isUpdating || isOnline || isLocked)}
        >
          Remove
        </button>
      )}
    </div>
  );
}
