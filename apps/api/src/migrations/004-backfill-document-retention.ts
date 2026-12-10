import { Db } from 'mongodb';
import { calculateDocumentExpiry, DOCUMENT_RETENTION_MS } from '@snapprint/domain';
import {
  MigrationExecutionContext,
  MigrationPlanResult,
  SchemaMigration,
} from './migration-runner.js';

export const BACKFILL_DOCUMENT_RETENTION_MIGRATION_ID = '20261210_004_backfill_document_retention';

interface LegacyRetentionAuditSummary {
  totalAssets: number;
  assetsMissingRetention: number;
  assetsMissingUploadTimestamp: number;
  assetsAlreadyOlderThan24h: number;
  affectedActiveOrders: number;
  affectedRetryablePrintJobs: number;
}

function parseVerifiedTimestamp(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export async function inspectLegacyDocumentRetentionState(
  db: Db,
  now: Date = new Date()
): Promise<LegacyRetentionAuditSummary> {
  const cutoffMs = now.getTime() - DOCUMENT_RETENTION_MS;
  const assets = await db
    .collection('photo_assets')
    .find(
      {},
      {
        projection: {
          _id: 0,
          assetId: 1,
          studioId: 1,
          createdAt: 1,
          expiresAt: 1,
          deletionStatus: 1,
        },
      }
    )
    .toArray();

  let assetsMissingRetention = 0;
  let assetsMissingUploadTimestamp = 0;
  const olderAssetIds: string[] = [];

  for (const asset of assets) {
    const verifiedCreatedAt = parseVerifiedTimestamp(asset.createdAt);
    if (!verifiedCreatedAt) {
      assetsMissingUploadTimestamp += 1;
      continue;
    }
    if (!asset.expiresAt || !asset.deletionStatus) {
      assetsMissingRetention += 1;
    }
    if (verifiedCreatedAt.getTime() <= cutoffMs && asset.deletionStatus !== 'deleted') {
      olderAssetIds.push(String(asset.assetId));
    }
  }

  let affectedActiveOrders = 0;
  let affectedRetryablePrintJobs = 0;

  if (olderAssetIds.length > 0) {
    [affectedActiveOrders, affectedRetryablePrintJobs] = await Promise.all([
      db.collection('orders').countDocuments({
        status: { $in: ['submitted', 'processing', 'ready'] },
        'items.assetId': { $in: olderAssetIds },
      }),
      db.collection('print_jobs').countDocuments({
        status: { $in: ['pending', 'processing', 'stalled', 'failed'] },
        assetId: { $in: olderAssetIds },
      }),
    ]);
  }

  return {
    totalAssets: assets.length,
    assetsMissingRetention,
    assetsMissingUploadTimestamp,
    assetsAlreadyOlderThan24h: olderAssetIds.length,
    affectedActiveOrders,
    affectedRetryablePrintJobs,
  };
}

export const backfillDocumentRetentionMigration: SchemaMigration = {
  migrationId: BACKFILL_DOCUMENT_RETENTION_MIGRATION_ID,
  version: '004',
  description:
    'Audit and backfill authoritative 24-hour document retention expiresAt and deletionStatus on legacy photo_assets without fabricating missing timestamps.',
  backupPrerequisite:
    'Verified Atlas snapshot or mongodump of snapprint (photo_assets, orders, print_jobs) taken before --execute.',

  async plan(db: Db): Promise<MigrationPlanResult> {
    const summary = await inspectLegacyDocumentRetentionState(db);
    const blockers: string[] = [];
    if (summary.assetsMissingUploadTimestamp > 0) {
      blockers.push(
        `Found ${summary.assetsMissingUploadTimestamp} photo_assets record(s) without a verified createdAt timestamp.`
      );
    }

    const hasPendingWork = summary.assetsMissingRetention > 0;
    return {
      hasPendingWork,
      compatibleWithTargetSchema: !hasPendingWork && blockers.length === 0,
      blockers,
      summary: { ...summary },
    };
  },

  async apply(db: Db, ctx: MigrationExecutionContext): Promise<Record<string, unknown>> {
    const candidates = await db
      .collection('photo_assets')
      .find(
        { $or: [{ expiresAt: { $exists: false } }, { deletionStatus: { $exists: false } }] },
        {
          projection: {
            _id: 0,
            assetId: 1,
            studioId: 1,
            createdAt: 1,
            expiresAt: 1,
            deletionStatus: 1,
          },
        }
      )
      .toArray();

    let backfilledActive = 0;
    let backfilledDeleted = 0;

    for (const asset of candidates) {
      const verifiedCreatedAt = parseVerifiedTimestamp(asset.createdAt);
      if (!verifiedCreatedAt) continue;

      const assetId = String(asset.assetId);
      const studioId = String(asset.studioId);
      const expiresAt =
        parseVerifiedTimestamp(asset.expiresAt) ?? calculateDocumentExpiry(verifiedCreatedAt);

      const purgedOrder = await db
        .collection('orders')
        .findOne(
          { studioId, items: { $elemMatch: { assetId, isDeleted: true } } },
          { projection: { _id: 0, items: 1 } }
        );
      const purgedItem = (
        purgedOrder?.items as
          | Array<{ assetId?: string; isDeleted?: boolean; deletedAt?: string }>
          | undefined
      )?.find((i) => i.assetId === assetId && i.isDeleted);

      if (purgedItem) {
        const deletedAt = parseVerifiedTimestamp(purgedItem.deletedAt) ?? ctx.now;
        await db.collection('photo_assets').updateOne(
          { studioId, assetId },
          {
            $set: {
              expiresAt,
              deletionStatus: 'deleted',
              deletedAt,
              deletionReason: 'manual_operator_delete',
            },
          }
        );
        backfilledDeleted += 1;
      } else {
        await db.collection('photo_assets').updateOne(
          { studioId, assetId },
          {
            $set: {
              expiresAt,
              deletionStatus: asset.deletionStatus || 'active',
              deletionAttempts: 0,
            },
          }
        );
        backfilledActive += 1;
      }
    }

    return {
      backfilledActive,
      backfilledDeleted,
    };
  },

  async verify(db: Db): Promise<{ ok: boolean; details: Record<string, unknown> }> {
    const summary = await inspectLegacyDocumentRetentionState(db);
    return {
      ok: summary.assetsMissingRetention === 0 && summary.assetsMissingUploadTimestamp === 0,
      details: { ...summary },
    };
  },
};
