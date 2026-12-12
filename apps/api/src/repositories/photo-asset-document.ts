import type {
  AllowedMimeType,
  DocumentDeletionReason,
  DocumentDeletionStatus,
} from '@snapprint/contracts';

export interface PhotoAssetDocument {
  assetId: string;
  studioId: string;
  sessionId: string;
  originalFilename: string;
  mimeType: AllowedMimeType;
  fileSizeBytes: number;
  widthPx?: number | null;
  heightPx?: number | null;
  dpiX?: number | null;
  dpiY?: number | null;
  hasReliablePhysicalSize?: boolean | null;
  physicalWidthMm?: number | null;
  physicalHeightMm?: number | null;
  pageCount?: number | null;
  storageKey: string;
  createdAt: Date;
  expiresAt?: Date | null;
  deletionStatus?: DocumentDeletionStatus | null;
  deletedAt?: Date | null;
  deletionReason?: DocumentDeletionReason | null;
  deletionAttempts?: number | null;
  lastDeletionError?: string | null;
  nextDeletionAttemptAt?: Date | null;
  deletionLockUntil?: Date | null;
  deletionLockedBy?: string | null;
  permanentFailureAt?: Date | null;
  smartPaperOutput?: boolean;
  pendingUpload?: boolean;
  uploadHash?: string;
  pendingUploadUntil?: Date;
  uploadOwner?: string;
  pendingOrderRefs?: number | null;
  pendingOrderPinExpiresAt?: Date | null;
  updatedAt?: Date | null;
}
