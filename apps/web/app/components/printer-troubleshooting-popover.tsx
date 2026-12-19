'use client';

import React from 'react';
import { PLATFORM_BRANDING } from '@snapprint/contracts';
import { DEFAULT_SERVICE_BINARY_NAME, getServiceDownloadUrl } from '../../src/printer-client';

interface PrinterTroubleshootingPopoverProps {
  id?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onClose?: () => void;
}

export function PrinterTroubleshootingPopover({
  id = 'printer-troubleshoot-popover',
  onMouseEnter,
  onMouseLeave,
  onClose,
}: PrinterTroubleshootingPopoverProps) {
  const downloadUrl = getServiceDownloadUrl();

  return (
    <div
      id={id}
      role="tooltip"
      aria-label="Printer troubleshooting instructions"
      className="portal-troubleshoot-popover"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="portal-troubleshoot-header">
        <strong>Printer Offline?</strong>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close troubleshooting help"
            className="portal-troubleshoot-close"
          >
            ✕
          </button>
        )}
      </div>

      <ol className="portal-troubleshoot-steps">
        <li>Check whether the printer is powered ON.</li>
        <li>Check whether the printer cable is properly connected.</li>
        <li>Make sure the printer is connected to the shop computer.</li>
        <li>
          If the printer is powered ON and the cable is properly connected, download and run the
          SnapPrint Windows Print Service, then pair it with your shop.
        </li>
      </ol>

      <div style={{ margin: '8px 0 10px' }}>
        <a
          href={downloadUrl}
          download={DEFAULT_SERVICE_BINARY_NAME}
          target="_blank"
          rel="noopener noreferrer"
          className="portal-troubleshoot-download-btn"
        >
          📥 Download Print Service (.exe)
        </a>
      </div>

      <p className="portal-troubleshoot-support-text">
        If the printer is powered ON, the cable is connected correctly, and the agent is installed
        and paired, but the printer still remains Offline, contact immediate support:
      </p>

      <a href={`tel:${PLATFORM_BRANDING.supportPhones[0]}`} className="portal-troubleshoot-phone">
        📞 {PLATFORM_BRANDING.supportPhones[0]}
      </a>
    </div>
  );
}
