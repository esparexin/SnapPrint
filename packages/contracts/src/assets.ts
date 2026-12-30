import { z } from 'zod';
import { StudioIdSchema } from './tenant.js';

export const AllowedImageMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
] as const;

export const AllowedImageMimeTypeSchema = z.enum(AllowedImageMimeTypes);
export type AllowedImageMimeType = z.infer<typeof AllowedImageMimeTypeSchema>;

export const AllowedDocumentMimeTypes = ['application/pdf'] as const;

export const AllowedDocumentMimeTypeSchema = z.enum(AllowedDocumentMimeTypes);
export type AllowedDocumentMimeType = z.infer<typeof AllowedDocumentMimeTypeSchema>;

export const AllowedMimeTypes = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
] as const;

export const AllowedMimeTypeSchema = z.enum(AllowedMimeTypes);
export type AllowedMimeType = z.infer<typeof AllowedMimeTypeSchema>;

export const UploadWorkflowKinds = ['image', 'document'] as const;
export const UploadWorkflowKindSchema = z.enum(UploadWorkflowKinds);
export type UploadWorkflowKind = z.infer<typeof UploadWorkflowKindSchema>;

export function isImageMimeType(mimeType: string): mimeType is AllowedImageMimeType {
  return (AllowedImageMimeTypes as readonly string[]).includes(mimeType);
}

export function isDocumentMimeType(mimeType: string): mimeType is AllowedDocumentMimeType {
  return (AllowedDocumentMimeTypes as readonly string[]).includes(mimeType);
}

export function classifyMimeTypeWorkflow(mimeType: string): UploadWorkflowKind | null {
  if (isImageMimeType(mimeType)) return 'image';
  if (isDocumentMimeType(mimeType)) return 'document';
  return null;
}

export const UploadLimits = {
  maxFileSize: 50 * 1024 * 1024, // 50MB
  maxFilesPerSession: 50,
} as const;

export const DOCUMENT_RETENTION_HOURS = 24;
export const DOCUMENT_RETENTION_MS = DOCUMENT_RETENTION_HOURS * 60 * 60 * 1000;

export const DocumentDeletionStatuses = ['active', 'deletion_pending', 'deleted'] as const;
export const DocumentDeletionStatusSchema = z.enum(DocumentDeletionStatuses);
export type DocumentDeletionStatus = z.infer<typeof DocumentDeletionStatusSchema>;

export const DocumentDeletionReasons = [
  'retention_expired',
  'manual_operator_delete',
  'customer_session_delete',
] as const;
export const DocumentDeletionReasonSchema = z.enum(DocumentDeletionReasons);
export type DocumentDeletionReason = z.infer<typeof DocumentDeletionReasonSchema>;

export const UploadAssetQuerySchema = z.object({
  assetId: z
    .string()
    .min(16)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
});

export const PhotoAssetSchema = z.object({
  assetId: z.string().min(16).max(128),
  studioId: StudioIdSchema,
  sessionId: z.string().min(16).max(128),
  originalFilename: z.string().min(1).max(255),
  mimeType: AllowedMimeTypeSchema,
  fileSizeBytes: z.number().int().positive().max(UploadLimits.maxFileSize),
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
  dpiX: z.number().positive().max(10000).optional(),
  dpiY: z.number().positive().max(10000).optional(),
  hasReliablePhysicalSize: z.boolean().optional(),
  physicalWidthMm: z.number().positive().max(5000).optional(),
  physicalHeightMm: z.number().positive().max(5000).optional(),
  pageCount: z.number().int().positive().optional(),
  storageKey: z.string().min(10).max(512),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime().optional(),
  deletionStatus: DocumentDeletionStatusSchema.optional(),
  deletedAt: z.string().datetime().optional(),
  deletionReason: DocumentDeletionReasonSchema.optional(),
  deletionAttempts: z.number().int().nonnegative().optional(),
  lastDeletionError: z.string().max(500).optional(),
  nextDeletionAttemptAt: z.string().datetime().optional(),
});

export type PhotoAsset = z.infer<typeof PhotoAssetSchema>;

export const UploadIntentRequestSchema = z.object({
  filename: z.string().min(1).max(255),
  fileSizeBytes: z.number().int().positive().max(UploadLimits.maxFileSize),
  mimeType: AllowedMimeTypeSchema,
});

export type UploadIntentRequest = z.infer<typeof UploadIntentRequestSchema>;

export const UploadIntentResponseSchema = z.object({
  assetId: z.string().min(16).max(128),
  storageKey: z.string().min(10).max(512),
  uploadUrl: z.string().min(1),
  expiresAt: z.string().datetime(),
});

export type UploadIntentResponse = z.infer<typeof UploadIntentResponseSchema>;

export const PhotoAssetListResponseSchema = z.object({
  assets: z.array(PhotoAssetSchema),
  totalCount: z.number().int().nonnegative(),
  serverTime: z.string().datetime().optional(),
});

export type PhotoAssetListResponse = z.infer<typeof PhotoAssetListResponseSchema>;

export const AssetDeletionResponseSchema = z.object({
  success: z.boolean(),
  assetId: z.string().min(1),
});
export type AssetDeletionResponse = z.infer<typeof AssetDeletionResponseSchema>;
