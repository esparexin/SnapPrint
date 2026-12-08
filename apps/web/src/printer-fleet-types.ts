import {
  AgentPairingKey,
  CapabilityProvenance,
  DuplexSupport,
  PaperSize,
  PrinterHardwareTelemetry,
  PrinterPrintMode,
  PrinterRole,
  PrinterStatus,
  StudioDeviceRecord,
  StudioPrintRatesContract,
} from '@snapprint/contracts';

export interface StudioFleetAllowance {
  registeredCount: number;
  activeCount: number;
  /** @deprecated Legacy quota field; always undefined because printer capacity is unbounded. */
  maxActivePrinters?: number;
  /** @deprecated Legacy remaining-capacity field; always undefined because printer capacity is unbounded. */
  remainingActiveCapacity?: number;
  isLimitReached: boolean;
}

export interface StudioPrinter {
  id: string;
  studioId: string;
  name: string;
  driverName: string;
  role: PrinterRole;
  printMode?: PrinterPrintMode;
  isColorSupported: boolean;
  supportedPaperSizes: PaperSize[];
  duplexSupport?: DuplexSupport;
  supportedDuplexSizes?: PaperSize[];
  capabilityProvenance?: CapabilityProvenance;
  status: PrinterStatus;
  isDefaultOsPrinter?: boolean;
  isOsInstalled?: boolean;
  isEnabled?: boolean;
  portName?: string;
  manufacturer?: string;
  model?: string;
  assignmentType?: string;
  configLock?: { managedByAdmin?: boolean };
  telemetry?: PrinterHardwareTelemetry;
  deviceId?: string;
  deviceHostname?: string;
  printRates?: StudioPrintRatesContract;
  lastSeenAt: string;
}

export type AgentPairingKeyResponse = Pick<
  AgentPairingKey,
  'code' | 'studioId' | 'expiresAt' | 'status'
>;

export type AgentDevice = StudioDeviceRecord;

export type ShopPrinterStatus = 'not_added' | 'connected' | 'offline';
