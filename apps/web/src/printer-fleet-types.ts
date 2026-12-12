import type { AgentPairingKey, StudioDeviceRecord } from '@snapprint/contracts';
export type { StudioFleetAllowance, StudioPrinter } from '@snapprint/contracts';

export type AgentPairingKeyResponse = Pick<
  AgentPairingKey,
  'code' | 'studioId' | 'expiresAt' | 'status'
>;
export type AgentDevice = StudioDeviceRecord;
export type { ShopPrinterStatus } from '@snapprint/domain';
