'use client';

import React, { useState } from 'react';
import { CustomPaperSize, PrinterPrintMode } from '@snapprint/contracts';
import { resolveHardwareAlertLabel, resolveHardwareAlertSeverity } from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import { PrinterConfigPatch } from '../hooks/use-printer-fleet-data';
import { ConfirmModal } from './confirm-modal';
import { printerCardStyle, printerPill } from './operator-portal-styles';
import { PrinterBadges } from './printer-badges';
import { getPrinterNameBtnStyle, getPrinterStatusDotStyle } from './printer-compact-styles';
import { PrinterRowStatusControls } from './printer-row-status-controls';

interface PrinterRowItemProps {
  printer: StudioPrinter;
  deviceHostname?: string;
  customSizes?: CustomPaperSize[];
  isUpdating: boolean;
  isExpanded?: boolean;
  draftPrintMode?: PrinterPrintMode;
  onToggleExpand?: (printerId: string) => void;
  onPrintModeChange?: (printerId: string, printMode: PrinterPrintMode) => void;
  onConfigPatch?: (printerId: string, patch: PrinterConfigPatch) => void;
  onConfirmDuplex?: (printer: StudioPrinter) => void;
  onDeletePrinter?: (printerId: string) => void;
}

function getHardwareStatusPill(status: string): { label: string; bg: string; fg: string } {
  if (status === 'online') return { label: 'Online', bg: '#dcfce7', fg: '#166534' };
  if (status === 'busy') return { label: 'Printing', bg: '#e0f2fe', fg: '#0369a1' };
  if (status === 'error') return { label: 'Error', bg: '#fee2e2', fg: '#991b1b' };
  return { label: 'Offline', bg: '#f1f5f9', fg: '#475569' };
}

export function PrinterRowItem({
  printer,
  deviceHostname,
  customSizes,
  isUpdating,
  isExpanded = false,
  draftPrintMode,
  onToggleExpand,
  onPrintModeChange,
  onConfigPatch,
  onConfirmDuplex,
  onDeletePrinter,
}: PrinterRowItemProps) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const isLive = printer.status === 'online' || printer.status === 'busy';
  const isEnabled = printer.isEnabled !== false;
  const resolvedHost = deviceHostname || printer.deviceHostname;
  const hwAlert = printer.telemetry?.hardwareAlert;
  const alertIsErr =
    hwAlert && hwAlert !== 'none' && resolveHardwareAlertSeverity(hwAlert) === 'error';
  const statusPill = getHardwareStatusPill(printer.status);

  return (
    <div style={printerCardStyle}>
      <div style={{ flex: '1 1 240px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span style={getPrinterStatusDotStyle(printer.status, isEnabled)} />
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
          <span style={printerPill(statusPill.bg, statusPill.fg)}>{statusPill.label}</span>
          {!isEnabled && <span style={printerPill('#fee2e2', '#b91c1c')}>Disabled</span>}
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
          onConfirmDuplex={onConfirmDuplex}
        />
      </div>

      <PrinterRowStatusControls
        printer={printer}
        isOnline={isLive}
        isUpdating={isUpdating}
        draftPrintMode={draftPrintMode}
        onPrintModeChange={onPrintModeChange}
        onConfigPatch={onConfigPatch}
        onDeletePrinter={onDeletePrinter ? () => setConfirmRemove(true) : undefined}
      />
      <ConfirmModal
        isOpen={confirmRemove}
        isNested
        title="Remove Printer"
        message={`Remove "${printer.name}" from this studio's printer fleet?`}
        confirmLabel="Remove Printer"
        variant="danger"
        onConfirm={() => (setConfirmRemove(false), onDeletePrinter?.(printer.id))}
        onClose={() => setConfirmRemove(false)}
      />
    </div>
  );
}
