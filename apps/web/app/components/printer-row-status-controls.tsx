'use client';

import React from 'react';
import { PrinterPrintMode, PrinterRole } from '@snapprint/contracts';
import { normalizePrinterRole, resolveEffectivePrintMode } from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import { PrinterConfigPatch } from '../hooks/use-printer-fleet-data';
import { ROLE_COLORS } from './operator-portal-styles';
import {
  compactControlRowStyle,
  getPrinterRemoveBtnStyle,
  getPrinterStatusSelectStyle,
} from './printer-compact-styles';
import { getCompactEnableSwitchStyles } from './printer-switch-styles';

interface PrinterRowStatusControlsProps {
  printer: StudioPrinter;
  isOnline: boolean;
  isLocked: boolean;
  isUpdating: boolean;
  draftPrintMode?: PrinterPrintMode;
  onPrintModeChange?: (printerId: string, printMode: PrinterPrintMode) => void;
  onConfigPatch?: (printerId: string, patch: PrinterConfigPatch) => void;
  onDeletePrinter?: (printerId: string) => void;
}

export function PrinterRowStatusControls({
  printer,
  isOnline,
  isLocked,
  isUpdating,
  draftPrintMode,
  onPrintModeChange,
  onConfigPatch,
  onDeletePrinter,
}: PrinterRowStatusControlsProps) {
  const isEnabled = printer.isEnabled !== false;
  const role = normalizePrinterRole(printer.role);
  const printMode = draftPrintMode ?? resolveEffectivePrintMode(printer);
  const roleTheme = ROLE_COLORS[role] || { bg: '#f8fafc', color: '#475569' };
  const modeId = `printer-mode-${printer.id}`;
  const roleId = `printer-role-${printer.id}`;
  const switchId = `printer-enabled-${printer.id}`;
  const controlsDisabled = isUpdating || isLocked || !onConfigPatch;
  const printModeDisabled =
    isUpdating || isLocked || !printer.isColorSupported || !onPrintModeChange;
  const switchStyles = getCompactEnableSwitchStyles(isEnabled, controlsDisabled);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
      <div style={compactControlRowStyle}>
        <label htmlFor={modeId} className="sr-only">
          Print Type for {printer.name}
        </label>
        <select
          id={modeId}
          aria-label={`Print Type for ${printer.name}`}
          value={printMode}
          disabled={printModeDisabled}
          title={
            !printer.isColorSupported
              ? 'Monochrome hardware supports B&W Only'
              : `Print Type for ${printer.name}`
          }
          onChange={(e) => onPrintModeChange?.(printer.id, e.target.value as PrinterPrintMode)}
          style={{
            minHeight: '34px',
            ...getPrinterStatusSelectStyle('#f8fafc', '#0f172a'),
          }}
        >
          <option value="bw_only">B&amp;W Only</option>
          <option value="color_only" disabled={!printer.isColorSupported}>
            Colour Only
          </option>
          <option value="both" disabled={!printer.isColorSupported}>
            Both (B&amp;W &amp; Colour)
          </option>
        </select>

        <label htmlFor={roleId} className="sr-only">
          Role for {printer.name}
        </label>
        <select
          id={roleId}
          aria-label={`Role for ${printer.name}`}
          value={role}
          disabled={controlsDisabled}
          onChange={(e) => onConfigPatch?.(printer.id, { role: e.target.value as PrinterRole })}
          style={{
            minHeight: '34px',
            ...getPrinterStatusSelectStyle(roleTheme.bg, roleTheme.color),
          }}
        >
          <option value="primary">Primary</option>
          <option value="backup">Backup</option>
        </select>

        <div style={switchStyles.wrapper}>
          <label htmlFor={switchId} style={switchStyles.label}>
            Printer enabled
          </label>
          <button
            id={switchId}
            type="button"
            role="switch"
            aria-checked={isEnabled}
            aria-label={`Printer enabled for ${printer.name}`}
            disabled={controlsDisabled}
            onClick={() => {
              if (!controlsDisabled) onConfigPatch?.(printer.id, { isEnabled: !isEnabled });
            }}
            style={switchStyles.button}
          >
            <span aria-hidden="true" style={switchStyles.track}>
              <span style={switchStyles.thumb} />
            </span>
            <span aria-hidden="true" style={switchStyles.stateText}>
              {isEnabled ? 'On' : 'Off'}
            </span>
          </button>
        </div>
      </div>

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
