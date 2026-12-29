'use client';

import React from 'react';
import { PrinterIcon } from './portal-icons';

interface EmptyPrinterStateProps {
  onPairAgent: () => void;
  isBound?: boolean;
}

export function EmptyPrinterState({ onPairAgent, isBound = false }: EmptyPrinterStateProps) {
  return (
    <div className="portal-empty-card">
      <div className="portal-empty-icon" aria-hidden="true">
        <PrinterIcon size={24} />
      </div>
      <h3 className="portal-empty-title">No Printers Connected</h3>
      <p className="portal-empty-text">
        {isBound
          ? 'Your shop PC is connected. Register a printer from the SnapPrint app on your PC.'
          : 'Pair your shop Windows PC to detect and manage printers.'}
      </p>
      <button type="button" onClick={onPairAgent} className="portal-empty-cta">
        {isBound ? 'View Paired PC' : 'Generate Pairing Key'}
      </button>
    </div>
  );
}
