import {
  CapabilityProvenance,
  DuplexSupport,
  PaperSize,
  PrinterHardwareTelemetry,
  PrinterPrintMode,
  PrinterRole,
  PrinterStatus,
  StudioPrintRatesContract,
} from '@snapprint/contracts';

export interface StudioFleetAllowance {
  registeredCount: number;
  activeCount: number;
  maxActivePrinters?: number;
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

export interface AgentPairingKeyResponse {
  code: string;
  studioId: string;
  expiresAt: string;
  status: 'active' | 'consumed' | 'expired' | 'revoked';
}

export interface AgentDevice {
  deviceId: string;
  studioId: string;
  hostname: string;
  osPlatform: string;
  agentVersion: string;
  status: 'active' | 'revoked' | 'unbound';
  isOnline: boolean;
  lastHeartbeatAt: string;
  createdAt: string;
}

export type ShopPrinterStatus = 'not_added' | 'connected' | 'offline';
