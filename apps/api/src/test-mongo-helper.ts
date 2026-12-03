import { randomBytes } from 'node:crypto';
import { Db, MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';

export interface RealMongoTestContext {
  client: MongoClient;
  db: Db;
  dbName: string;
  uri: string;
  cleanup: () => Promise<void>;
}

let sharedServer: MongoMemoryServer | null = null;

export function assertSafeTestMongoUri(uri: string, dbName: string): void {
  const lowerUri = uri.toLowerCase();
  if (lowerUri.includes('mongodb+srv://') || lowerUri.includes('mongodb.net')) {
    throw new Error(
      'SAFETY_ABORT: Automated tests must NEVER connect to Atlas/production clusters.'
    );
  }
  if (!dbName.startsWith('snapprint_test_') || dbName === 'snapprint') {
    throw new Error(`SAFETY_ABORT: Refusing unsafe test database name '${dbName}'.`);
  }
}

async function resolveTestUri(): Promise<string> {
  const envUri = process.env.MONGODB_TEST_URI?.trim();
  if (envUri) return envUri;
  if (!sharedServer) {
    sharedServer = await MongoMemoryServer.create();
  }
  return sharedServer.getUri();
}

export async function stopSharedTestMongoServer(): Promise<void> {
  if (sharedServer) {
    const s = sharedServer;
    sharedServer = null;
    await s.stop().catch(() => {});
  }
}

export async function createRealMongoTestContext(
  prefix = 'snapprint_test'
): Promise<RealMongoTestContext> {
  const dbName = `${prefix}_${randomBytes(6).toString('hex')}`;
  const uri = await resolveTestUri();
  assertSafeTestMongoUri(uri, dbName);

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000,
    ignoreUndefined: true,
  });
  await client.connect();
  const db = client.db(dbName);

  const cleanup = async () => {
    await db.dropDatabase().catch(() => {});
    await client.close().catch(() => {});
  };

  return { client, db, dbName, uri, cleanup };
}
