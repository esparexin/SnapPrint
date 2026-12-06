import { ClientSession, Db } from 'mongodb';
import {
  CUSTOM_PAPER_SIZES_COLLECTION,
  CustomPaperSizeDocument,
} from '../repositories/custom-paper-size.repository.js';
import {
  inspectCustomPaperSizeState,
  TARGET_CPS_INDEX_NAME,
} from './custom-paper-size-inspector.js';
import { runWithOptionalTransaction } from './migration-lock.js';
import {
  MigrationExecutionContext,
  MigrationPlanResult,
  SchemaMigration,
} from './migration-runner.js';

export const CUSTOM_PAPER_SIZE_UNIQUENESS_MIGRATION_ID =
  '20261206_002_custom_paper_size_printer_spec_uniqueness';

export const reconcileCustomPaperSizeUniquenessMigration: SchemaMigration = {
  migrationId: CUSTOM_PAPER_SIZE_UNIQUENESS_MIGRATION_ID,
  version: '002',
  description:
    'Backfill normalizedKey on studio_paper_sizes without deleting duplicate/referenced records and create uid_studio_paper_size_printer_spec.',
  backupPrerequisite:
    'Verified Atlas snapshot or mongodump of snapprint (studio_paper_sizes, studio_printers, orders, print_jobs) taken before --execute.',

  async plan(db: Db): Promise<MigrationPlanResult> {
    const state = await inspectCustomPaperSizeState(db);
    const hasPendingWork =
      state.backfillTargets.length > 0 || state.duplicateGroups.length > 0 || !state.hasUniqueIndex;
    return {
      hasPendingWork,
      compatibleWithTargetSchema:
        state.blockers.length === 0 &&
        state.backfillTargets.length === 0 &&
        state.duplicateGroups.length === 0,
      blockers: state.blockers,
      summary: {
        totalCustomSizes: state.totalCustomSizes,
        nullOrMissingFields: state.nullOrMissingFields,
        backfillCount: state.backfillTargets.length,
        duplicateGroupCount: state.duplicateGroups.length,
        duplicateGroups: state.duplicateGroups,
        hasTargetUniqueIndex: state.hasUniqueIndex,
      },
    };
  },

  async apply(db: Db, ctx: MigrationExecutionContext): Promise<Record<string, unknown>> {
    const state = await inspectCustomPaperSizeState(db);
    if (state.blockers.length > 0) {
      throw new Error(`Migration blocked: ${state.blockers.join('; ')}`);
    }

    let backfilledCount = 0;
    await runWithOptionalTransaction(ctx.client, async (session?: ClientSession) => {
      const sOpt = session ? { session } : {};
      for (const target of state.backfillTargets) {
        const res = await db
          .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
          .updateOne(
            { studioId: target.studioId, id: target.id },
            { $set: { normalizedKey: target.expectedKey, updatedAt: ctx.now } },
            sOpt
          );
        backfilledCount += res.modifiedCount;
      }
    });

    await db.collection(CUSTOM_PAPER_SIZES_COLLECTION).createIndexes([
      {
        key: { studioId: 1, printerId: 1, normalizedKey: 1 },
        unique: true,
        name: TARGET_CPS_INDEX_NAME,
      },
    ]);

    return {
      backfilledCount,
      targetIndexEnsured: TARGET_CPS_INDEX_NAME,
    };
  },

  async verify(db: Db): Promise<{ ok: boolean; details: Record<string, unknown> }> {
    const state = await inspectCustomPaperSizeState(db);
    const ok =
      state.nullOrMissingFields === 0 &&
      state.backfillTargets.length === 0 &&
      state.duplicateGroups.length === 0 &&
      state.hasUniqueIndex;
    return {
      ok,
      details: {
        totalCustomSizes: state.totalCustomSizes,
        nullOrMissingFields: state.nullOrMissingFields,
        remainingBackfillCount: state.backfillTargets.length,
        remainingDuplicateGroups: state.duplicateGroups.length,
        hasTargetUniqueIndex: state.hasUniqueIndex,
      },
    };
  },
};
