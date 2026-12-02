'use client';

import React from 'react';
import { CustomPaperSize, PrinterRole } from '@snapprint/contracts';
import { resolveHardwareAlertLabel, resolveHardwareAlertSeverity } from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import { printerCardStyle, printerPill } from './operator-portal-styles';
import { PrinterBadges } from './printer-badges';
import { getPrinterNameBtnStyle, getPrinterStatusDotStyle } from './printer-compact-styles';
import { PrinterRowStatusControls } from './printer-row-status-controls';

interface PrinterRowItemProps {
  printer: StudioPrinter;
  deviceHostname?: string;
  customSizes?: CustomPaperSize[];
  adminManagedConfig?: boolean;
  isUpdating: boolean;
  isExpanded?: boolean;
  onToggleExpand?: (printerId: string) => void;
  onStatusChange?: (printerId: string, value: PrinterRole | 'deactivated') => void;
  onRoleChange?: (printerId: string, role: PrinterRole) => void;
  onConfirmDuplex?: (printer: StudioPrinter) => void;
  onDeletePrinter?: (printerId: string) => void;
}

export function PrinterRowItem({
  printer,
  deviceHostname,
  customSizes,
  adminManagedConfig = false,
  isUpdating,
  isExpanded = false,
  onToggleExpand,
  onStatusChange,
  onRoleChange,
  onConfirmDuplex,
  onDeletePrinter,
}: PrinterRowItemProps) {
  const isOnline = printer.status === 'online';
  const isDeactivated = printer.isEnabled === false;
  const isLocked = adminManagedConfig || Boolean(printer.configLock?.managedByAdmin);
  const resolvedHost = deviceHostname || printer.deviceHostname;
  const hwAlert = printer.telemetry?.hardwareAlert;
  const alertIsErr =
    hwAlert && hwAlert !== 'none' && resolveHardwareAlertSeverity(hwAlert) === 'error';

  return (
    <div style={printerCardStyle}>
      <div style={{ flex: '1 1 240px', minWidth: '240px' }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span style={getPrinterStatusDotStyle(isOnline && !isDeactivated)} />
          {onToggleExpand ? (
            <button
              type="button"
              onClick={() => onToggleExpand(printer.id)}
              aria-expanded={isExpanded}
              style={{ minHeight: '28px', ...getPrinterNameBtnStyle(isExpanded) }}
            >
              <span>{printer.name}</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.25"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={isExpanded ? 'M18 15l-6-6-6 6' : 'M6 9l6 6 6-6'}
                />
              </svg>
            </button>
          ) : (
            <strong style={{ fontSize: '0.875rem', color: '#0f172a' }}>{printer.name}</strong>
          )}
          {isDeactivated && <span style={printerPill('#fee2e2', '#b91c1c')}>Deactivated</span>}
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
          {hwAlert && hwAlert !== 'none' && (
            <span
              style={printerPill(
                alertIsErr ? '#fee2e2' : '#fef3c7',
                alertIsErr ? '#991b1b' : '#92400e'
              )}
            >
              {resolveHardwareAlertLabel(hwAlert)}
            </span>
          )}
        </div>
        <div style={{ fontSize: '0.75rem', color: '#64748b', margin: '4px 0 8px' }}>
          Driver: {printer.driverName}
          {printer.portName && ` · Port: ${printer.portName}`}
          {resolvedHost && ` · Host: ${resolvedHost}`}
        </div>
        <PrinterBadges
          printer={printer}
          customSizes={customSizes}
          onConfirmDuplex={isLocked ? undefined : onConfirmDuplex}
        />
      </div>

      <PrinterRowStatusControls
        printer={printer}
        isOnline={isOnline}
        isLocked={isLocked}
        isUpdating={isUpdating}
        onStatusChange={onStatusChange}
        onRoleChange={onRoleChange}
        onDeletePrinter={onDeletePrinter}
      />
    </div>
  );
}
