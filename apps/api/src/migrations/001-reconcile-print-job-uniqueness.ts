import { ClientSession, Db } from 'mongodb';
import { OrderDocument, ORDERS_COLLECTION } from '../repositories/order.repository.js';
import { PRINT_JOBS_COLLECTION, PrintJobDocument } from '../repositories/print-job.repository.js';
import { runWithOptionalTransaction } from './migration-lock.js';
import {
  MigrationExecutionContext,
  MigrationPlanResult,
  SchemaMigration,
} from './migration-runner.js';
import { inspectPrintJobState, TARGET_INDEX_NAME } from './print-job-inspector.js';

export const PRINT_JOB_UNIQUENESS_MIGRATION_ID =
  '20261203_001_print_job_studio_order_item_uniqueness';
export const PRINT_JOBS_ARCHIVE_COLLECTION = 'print_jobs_duplicates_archive';

export { selectCanonicalPrintJob } from './print-job-inspector.js';

export const reconcilePrintJobUniquenessMigration: SchemaMigration = {
  migrationId: PRINT_JOB_UNIQUENESS_MIGRATION_ID,
  version: '001',
  description:
    'Archive duplicate print_jobs on (studioId, orderId, itemId), backfill complete order dispatch markers, and create uid_print_job_studio_order_item.',
  backupPrerequisite:
    'Verified Atlas snapshot or mongodump of snapprint (print_jobs, orders, payments) taken before --execute.',

  async plan(db: Db): Promise<MigrationPlanResult> {
    const state = await inspectPrintJobState(db);
    const hasPendingWork =
      state.duplicateGroups.length > 0 ||
      state.completeOrdersToBackfill.length > 0 ||
      !state.hasUniqueIndex;
    return {
      hasPendingWork,
      compatibleWithTargetSchema: state.blockers.length === 0 && state.duplicateGroups.length === 0,
      blockers: state.blockers,
      summary: {
        totalPrintJobs: state.totalPrintJobs,
        nullOrMissingKeys: state.nullOrMissingKeys,
        duplicateGroupCount: state.duplicateGroups.length,
        supersededRecordCount: state.duplicateGroups.reduce(
          (acc, g) => acc + g.supersededJobIds.length,
          0
        ),
        duplicateGroups: state.duplicateGroups,
        completeOrdersMissingDispatchMarker: state.completeOrdersToBackfill.length,
        hasTargetUniqueIndex: state.hasUniqueIndex,
      },
    };
  },

  async apply(db: Db, ctx: MigrationExecutionContext): Promise<Record<string, unknown>> {
    const state = await inspectPrintJobState(db);
    if (state.blockers.length > 0) {
      throw new Error(`Migration blocked: ${state.blockers.join('; ')}`);
    }

    const archiveCol = db.collection(PRINT_JOBS_ARCHIVE_COLLECTION);
    await archiveCol.createIndexes([
      { key: { migrationId: 1, jobId: 1 }, unique: true, name: 'uid_archive_migration_job' },
      { key: { studioId: 1, orderId: 1, itemId: 1 }, name: 'idx_archive_studio_order_item' },
    ]);

    let archivedCount = 0;
    let deletedCount = 0;
    let ordersBackfilled = 0;

    await runWithOptionalTransaction(ctx.client, async (session?: ClientSession) => {
      const sOpt = session ? { session } : {};
      for (const grp of state.rawSupersededByGroup) {
        if (grp.supersededDocs.length === 0) continue;
        for (const doc of grp.supersededDocs) {
          const upsertRes = await archiveCol.updateOne(
            { migrationId: ctx.migrationId, jobId: doc.jobId },
            {
              $setOnInsert: {
                ...doc,
                migrationId: ctx.migrationId,
                canonicalJobId: grp.canonicalJobId,
                archivedAt: ctx.now,
                archiveReason: 'duplicate_studio_order_item',
              },
            },
            { upsert: true, ...sOpt }
          );
          if (upsertRes.upsertedCount > 0) archivedCount++;
        }

        const delRes = await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).deleteMany(
          {
            studioId: grp.key.studioId,
            orderId: grp.key.orderId,
            itemId: grp.key.itemId,
            jobId: { $in: grp.supersededDocs.map((d) => d.jobId) },
          },
          sOpt
        );
        deletedCount += delRes.deletedCount;
      }

      for (const ord of state.completeOrdersToBackfill) {
        const upd = await db
          .collection<OrderDocument>(ORDERS_COLLECTION)
          .updateOne(
            { studioId: ord.studioId, orderId: ord.orderId, jobsDispatchedAt: { $exists: false } },
            { $set: { jobsDispatchedAt: ctx.now, updatedAt: ctx.now } },
            sOpt
          );
        ordersBackfilled += upd.modifiedCount;
      }
    });

    await db.collection(PRINT_JOBS_COLLECTION).createIndexes([
      {
        key: { studioId: 1, orderId: 1, itemId: 1 },
        unique: true,
        name: TARGET_INDEX_NAME,
      },
    ]);

    return {
      duplicateGroupsReconciled: state.rawSupersededByGroup.length,
      archivedCount,
      deletedCount,
      ordersBackfilled,
      targetIndexEnsured: TARGET_INDEX_NAME,
    };
  },

  async verify(db: Db): Promise<{ ok: boolean; details: Record<string, unknown> }> {
    const state = await inspectPrintJobState(db);
    const ok =
      state.nullOrMissingKeys === 0 && state.duplicateGroups.length === 0 && state.hasUniqueIndex;
    return {
      ok,
      details: {
        totalPrintJobs: state.totalPrintJobs,
        nullOrMissingKeys: state.nullOrMissingKeys,
        remainingDuplicateGroups: state.duplicateGroups.length,
        hasTargetUniqueIndex: state.hasUniqueIndex,
      },
    };
  },
};
