import { ClientSession, Db, MongoClient } from 'mongodb';

export const MIGRATION_LOCKS_COLLECTION = '_migration_locks';
const LOCK_ID = 'schema_migration';
const LOCK_LEASE_MS = 300_000;

async function supportsTransactions(client?: MongoClient): Promise<boolean> {
  if (!client) return false;
  try {
    const hello = await client.db('admin').command({ hello: 1 });
    return Boolean(hello?.setName);
  } catch {
    return false;
  }
}

export async function runWithOptionalTransaction<T>(
  client: MongoClient | undefined,
  fn: (session?: ClientSession) => Promise<T>
): Promise<T> {
  if (!(await supportsTransactions(client)) || !client) {
    return fn(undefined);
  }
  const session = client.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function acquireMigrationLock(
  db: Db,
  holderId: string,
  migrationId: string,
  now: Date
): Promise<void> {
  const locks = db.collection(MIGRATION_LOCKS_COLLECTION);
  await locks.createIndexes([{ key: { lockId: 1 }, unique: true, name: 'uid_migration_lock_id' }]);

  const expiresAt = new Date(now.getTime() + LOCK_LEASE_MS);
  await locks.deleteMany({ lockId: LOCK_ID, expiresAt: { $lt: now } });

  try {
    await locks.insertOne({
      lockId: LOCK_ID,
      holderId,
      migrationId,
      acquiredAt: now,
      expiresAt,
    });
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: number }).code === 11000
    ) {
      throw new Error(
        `CONCURRENT_MIGRATION_IN_PROGRESS: Another migration holds lock '${LOCK_ID}'.`
      );
    }
    throw err;
  }
}

export async function releaseMigrationLock(db: Db, holderId: string): Promise<void> {
  await db
    .collection(MIGRATION_LOCKS_COLLECTION)
    .deleteMany({ lockId: LOCK_ID, holderId })
    .catch(() => {});
}
