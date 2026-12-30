import { z } from 'zod';
import { PaperSizeSchema, PrintOrientationSchema, PrintScalingSchema } from './document-print.js';
import { DiscoveredPrinterSchema, PrinterIdSchema, PrinterRoleSchema } from './printer-core.js';
import { StudioIdSchema } from './tenant.js';

export const PairingStatusCodeSchema = z.enum(['active', 'consumed', 'expired', 'revoked']);
export type PairingStatusCode = z.infer<typeof PairingStatusCodeSchema>;

export const AgentPairingKeySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^SNAP-[A-Z0-9]{4}-[A-Z0-9]{4}$/, {
      message: 'Pairing code must match format SNAP-XXXX-YYYY',
    }),
  studioId: StudioIdSchema,
  expiresAt: z.string().datetime(),
  status: PairingStatusCodeSchema.default('active'),
  createdAt: z.string().datetime(),
});
export type AgentPairingKey = z.infer<typeof AgentPairingKeySchema>;

export const AgentPairingKeyResponseSchema = AgentPairingKeySchema.pick({
  code: true,
  studioId: true,
  expiresAt: true,
  status: true,
});
export type AgentPairingKeyResponse = z.infer<typeof AgentPairingKeyResponseSchema>;

export const AgentEnrollmentRequestSchema = z.object({
  pairingCode: z
    .string()
    .trim()
    .regex(/^SNAP-[A-Z0-9]{4}-[A-Z0-9]{4}$/),
  agentVersion: z.string().trim().min(1).max(32),
  hostname: z.string().trim().min(1).max(128),
  osPlatform: z.enum(['win32', 'darwin', 'linux']),
});
export type AgentEnrollmentRequest = z.infer<typeof AgentEnrollmentRequestSchema>;

export type AgentSyncMode = 'full' | 'status_only';
export const AgentSyncModeSchema = z.enum(['full', 'status_only']);
export const AgentSyncPrintersRequestSchema = z.object({
  printers: z.array(DiscoveredPrinterSchema),
  timestamp: z.string().datetime(),
  syncMode: AgentSyncModeSchema.optional(),
});
export type AgentSyncPrintersRequest = z.infer<typeof AgentSyncPrintersRequestSchema>;

export const UpdatePrinterRoleRequestSchema = z.object({ role: PrinterRoleSchema });
export type UpdatePrinterRoleRequest = z.infer<typeof UpdatePrinterRoleRequestSchema>;

export const PrintJobStatusSchema = z.enum([
  'pending',
  'processing',
  'completed',
  'failed',
  'stalled',
]);
export type PrintJobStatus = z.infer<typeof PrintJobStatusSchema>;

export const PrintJobPaperSizeMetaSchema = z.object({
  name: z.string().trim().min(1).max(64),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
});
export type PrintJobPaperSizeMeta = z.infer<typeof PrintJobPaperSizeMetaSchema>;

export const PrintJobRecordSchema = z.object({
  jobId: z.string().trim().min(3).max(64),
  studioId: StudioIdSchema,
  orderId: z.string().trim().min(3).max(64),
  itemId: z.string().trim().min(1).max(64),
  assetId: z.string().trim().min(1).max(128),
  targetPrinterId: PrinterIdSchema,
  printerName: z.string().trim().min(1).max(120),
  deviceId: z.string().optional(),
  colorMode: z.enum(['bw', 'color']),
  paperSize: PaperSizeSchema,
  paperSizeMeta: PrintJobPaperSizeMetaSchema.optional(),
  sides: z.enum(['single', 'double']),
  orientation: PrintOrientationSchema.optional(),
  scaling: PrintScalingSchema.optional(),
  isPrecomposedOutput: z.boolean().optional(),
  copies: z.number().int().min(1).max(100).default(1),
  filename: z.string().trim().min(1).max(256),
  pageRange: z.string().optional(),
  status: PrintJobStatusSchema.default('pending'),
  claimedByDeviceId: z.string().optional(),
  leaseExpiresAt: z.string().datetime().optional(),
  pagesPrinted: z.number().int().nonnegative().optional(),
  totalPages: z.number().int().positive().optional(),
  errorMessage: z.string().optional(),
  createdAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
});
export type PrintJobRecord = z.infer<typeof PrintJobRecordSchema>;

export const AGENT_PENDING_JOBS_MAX_WAIT_MS = 25_000;

export const AgentPendingJobsQuerySchema = z.object({
  waitMs: z.preprocess((raw) => {
    if (raw === undefined || raw === null || raw === '') return 0;
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(Math.floor(n), AGENT_PENDING_JOBS_MAX_WAIT_MS);
  }, z.number().int().min(0).max(AGENT_PENDING_JOBS_MAX_WAIT_MS)),
});
export type AgentPendingJobsQuery = z.infer<typeof AgentPendingJobsQuerySchema>;

export const AgentPendingJobsResponseSchema = z.object({
  jobs: z.array(PrintJobRecordSchema),
});
export type AgentPendingJobsResponse = z.infer<typeof AgentPendingJobsResponseSchema>;

export const AgentHeartbeatRequestSchema = z
  .object({
    agentVersion: z.string().trim().min(1).max(32).optional(),
  })
  .optional();
export type AgentHeartbeatRequest = z.infer<typeof AgentHeartbeatRequestSchema>;

export const AgentJobStatusUpdateRequestSchema = z.object({
  status: PrintJobStatusSchema,
  pagesPrinted: z.number().int().nonnegative().optional(),
  totalPages: z.number().int().positive().optional(),
  errorMessage: z.string().max(500).optional(),
});
export type AgentJobStatusUpdateRequest = z.infer<typeof AgentJobStatusUpdateRequestSchema>;

export const StudioDeviceRecordSchema = z.object({
  deviceId: z.string(),
  studioId: StudioIdSchema,
  boundUserId: z.string().optional(),
  workstationLabel: z.string().optional(),
  hostname: z.string(),
  osPlatform: z.enum(['win32', 'darwin', 'linux']),
  agentVersion: z.string(),
  status: z.enum(['active', 'revoked', 'unbound']),
  lastHeartbeatAt: z.string().datetime(),
  isOnline: z.boolean(),
  createdAt: z.string().datetime(),
});
export type StudioDeviceRecord = z.infer<typeof StudioDeviceRecordSchema>;

export const OrderPrintRetryResponseSchema = z.object({
  success: z.boolean(),
  orderId: z.string(),
  resetCount: z.number().int().nonnegative(),
  message: z.string(),
});
export type OrderPrintRetryResponse = z.infer<typeof OrderPrintRetryResponseSchema>;
