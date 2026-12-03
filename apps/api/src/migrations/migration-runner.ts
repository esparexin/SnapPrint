import { randomBytes } from 'node:crypto';
import { Db, MongoClient } from 'mongodb';
import { acquireMigrationLock, releaseMigrationLock } from './migration-lock.js';

export const SCHEMA_MIGRATIONS_COLLECTION = '_schema_migrations';

export interface SchemaMigrationRecord {
  migrationId: string;
  version: string;
  description: string;
  status: 'in_progress' | 'completed' | 'failed';
  startedAt: Date;
  completedAt?: Date;
  lastError?: string;
  summary?: Record<string, unknown>;
}

export interface MigrationPlanResult {
  hasPendingWork: boolean;
  compatibleWithTargetSchema: boolean;
  blockers: string[];
  summary: Record<string, unknown>;
}

export interface MigrationExecutionContext {
  client?: MongoClient;
  migrationId: string;
  now: Date;
}

export interface SchemaMigration {
  migrationId: string;
  version: string;
  description: string;
  backupPrerequisite: string;
  plan(db: Db): Promise<MigrationPlanResult>;
  apply(db: Db, ctx: MigrationExecutionContext): Promise<Record<string, unknown>>;
  verify(db: Db): Promise<{ ok: boolean; details: Record<string, unknown> }>;
}

export interface MigrationRunOptions {
  execute?: boolean;
  backupConfirmed?: boolean;
  checkOnly?: boolean;
  client?: MongoClient;
  holderId?: string;
  now?: Date;
}

export interface MigrationRunItemResult {
  migrationId: string;
  version: string;
  mode: 'check-only' | 'dry-run' | 'execute';
  action: 'pending' | 'already_applied' | 'applied' | 'recovered' | 'blocked';
  plan: MigrationPlanResult;
  verification?: { ok: boolean; details: Record<string, unknown> };
  appliedSummary?: Record<string, unknown>;
}

export async function runMigrations(
  db: Db,
  migrations: readonly SchemaMigration[],
  opts: MigrationRunOptions = {}
): Promise<MigrationRunItemResult[]> {
  const execute = opts.execute === true && opts.checkOnly !== true;
  const mode: 'check-only' | 'dry-run' | 'execute' = opts.checkOnly
    ? 'check-only'
    : execute
      ? 'execute'
      : 'dry-run';

  if (execute && !opts.backupConfirmed) {
    throw new Error(
      'BACKUP_CONFIRMATION_REQUIRED: Pass --confirm-backup after verifying a database snapshot/mongodump.'
    );
  }

  const now = opts.now ?? new Date();
  const holderId = opts.holderId ?? `mig_${randomBytes(6).toString('hex')}`;
  const results: MigrationRunItemResult[] = [];

  if (execute) {
    await db
      .collection<SchemaMigrationRecord>(SCHEMA_MIGRATIONS_COLLECTION)
      .createIndexes([{ key: { migrationId: 1 }, unique: true, name: 'uid_migration_id' }]);
    await acquireMigrationLock(db, holderId, 'batch', now);
  }

  try {
    for (const migration of migrations) {
      const existing = await db
        .collection<SchemaMigrationRecord>(SCHEMA_MIGRATIONS_COLLECTION)
        .findOne({ migrationId: migration.migrationId }, { projection: { _id: 0 } });
      const plan = await migration.plan(db);

      if (!execute) {
        const verified = !plan.hasPendingWork ? await migration.verify(db) : undefined;
        results.push({
          migrationId: migration.migrationId,
          version: migration.version,
          mode,
          action:
            plan.blockers.length > 0
              ? 'blocked'
              : !plan.hasPendingWork && existing?.status === 'completed'
                ? 'already_applied'
                : 'pending',
          plan,
          verification: verified,
        });
        continue;
      }

      if (existing?.status === 'completed' && !plan.hasPendingWork) {
        const verified = await migration.verify(db);
        if (verified.ok) {
          results.push({
            migrationId: migration.migrationId,
            version: migration.version,
            mode,
            action: 'already_applied',
            plan,
            verification: verified,
          });
          continue;
        }
      }

      if (plan.blockers.length > 0) {
        throw new Error(
          `MIGRATION_BLOCKED [${migration.migrationId}]: ${plan.blockers.join('; ')}`
        );
      }

      const wasInterrupted = existing?.status === 'in_progress' || existing?.status === 'failed';
      await db.collection<SchemaMigrationRecord>(SCHEMA_MIGRATIONS_COLLECTION).updateOne(
        { migrationId: migration.migrationId },
        {
          $set: {
            version: migration.version,
            description: migration.description,
            status: 'in_progress',
            startedAt: existing?.startedAt ?? now,
          },
          $unset: { lastError: '' },
        },
        { upsert: true }
      );

      try {
        const appliedSummary = await migration.apply(db, {
          client: opts.client,
          migrationId: migration.migrationId,
          now,
        });
        const verification = await migration.verify(db);
        if (!verification.ok) {
          throw new Error(
            `MIGRATION_VERIFICATION_FAILED [${migration.migrationId}]: ${JSON.stringify(verification.details)}`
          );
        }

        await db.collection<SchemaMigrationRecord>(SCHEMA_MIGRATIONS_COLLECTION).updateOne(
          { migrationId: migration.migrationId },
          {
            $set: {
              status: 'completed',
              completedAt: new Date(),
              summary: appliedSummary,
            },
          }
        );

        results.push({
          migrationId: migration.migrationId,
          version: migration.version,
          mode,
          action: wasInterrupted ? 'recovered' : 'applied',
          plan,
          appliedSummary,
          verification,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await db
          .collection<SchemaMigrationRecord>(SCHEMA_MIGRATIONS_COLLECTION)
          .updateOne(
            { migrationId: migration.migrationId },
            { $set: { status: 'failed', lastError: msg } }
          )
          .catch(() => {});
        throw err;
      }
    }
    return results;
  } finally {
    if (execute) {
      await releaseMigrationLock(db, holderId);
    }
  }
}
