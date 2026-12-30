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
  isUpdating: boolean;
  draftPrintMode?: PrinterPrintMode;
  onPrintModeChange?: (printerId: string, printMode: PrinterPrintMode) => void;
  onConfigPatch?: (printerId: string, patch: PrinterConfigPatch) => void;
  onDeletePrinter?: (printerId: string) => void;
}

export function PrinterRowStatusControls(props: PrinterRowStatusControlsProps) {
  const {
    printer,
    isOnline,
    isUpdating,
    draftPrintMode,
    onPrintModeChange,
    onConfigPatch,
    onDeletePrinter,
  } = props;
  const isEnabled = printer.isEnabled !== false;
  const role = normalizePrinterRole(printer.role);
  const printMode = draftPrintMode ?? resolveEffectivePrintMode(printer);
  const roleTheme = ROLE_COLORS[role] || { bg: '#f8fafc', color: '#475569' };
  const controlsDisabled = isUpdating || !onConfigPatch;
  const printModeDisabled = isUpdating || !printer.isColorSupported || !onPrintModeChange;
  const switchStyles = getCompactEnableSwitchStyles(isEnabled, controlsDisabled);

  return (
    <div
      className="portal-printer-controls"
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}
    >
      <div style={compactControlRowStyle}>
        <select
          id={`printer-mode-${printer.id}`}
          aria-label={`Print Type for ${printer.name}`}
          value={printMode}
          disabled={printModeDisabled}
          title={
            printer.isColorSupported
              ? `Print Type for ${printer.name}`
              : 'Monochrome hardware supports B&W Only'
          }
          onChange={(e) => onPrintModeChange?.(printer.id, e.target.value as PrinterPrintMode)}
          className="sp-control sp-control--compact sp-select"
          style={{
            width: 'auto',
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

        <select
          id={`printer-role-${printer.id}`}
          aria-label={`Role for ${printer.name}`}
          title={role === 'primary' ? 'Primary printer' : 'Backup printer'}
          value={role}
          disabled={controlsDisabled}
          onChange={(e) => onConfigPatch?.(printer.id, { role: e.target.value as PrinterRole })}
          className="sp-control sp-control--compact sp-select"
          style={{
            width: 'auto',
            maxWidth: '140px',
            ...getPrinterStatusSelectStyle(roleTheme.bg, roleTheme.color),
          }}
        >
          <option value="primary">Primary</option>
          <option value="backup">Backup</option>
        </select>

        <div style={switchStyles.wrapper}>
          <label htmlFor={`printer-enabled-${printer.id}`} style={switchStyles.label}>
            Printer enabled
          </label>
          <button
            id={`printer-enabled-${printer.id}`}
            type="button"
            role="switch"
            aria-checked={isEnabled}
            aria-label={`Printer enabled for ${printer.name}`}
            disabled={controlsDisabled}
            onClick={() =>
              !controlsDisabled && onConfigPatch?.(printer.id, { isEnabled: !isEnabled })
            }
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
          disabled={isUpdating || isOnline}
          title={
            isOnline
              ? 'Active online printers cannot be removed. Unbind workstation first.'
              : `Remove ${printer.name}`
          }
          onClick={() => onDeletePrinter(printer.id)}
          style={getPrinterRemoveBtnStyle(isUpdating || isOnline)}
        >
          Remove
        </button>
      )}
    </div>
  );
}
