import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { MongoClient } from 'mongodb';
import { sanitizeLogText } from '../error-handler.js';
import { runMigrations, SCHEMA_MIGRATIONS } from '../migrations/index.js';

interface CliFlags {
  execute: boolean;
  backupConfirmed: boolean;
  checkOnly: boolean;
}

export function parseMigrateArgs(argv: readonly string[]): CliFlags {
  const execute = argv.includes('--execute');
  const backupConfirmed = argv.includes('--confirm-backup');
  const checkOnly = argv.includes('--check-only');
  return { execute, backupConfirmed, checkOnly };
}

function loadEnvUriFromDotEnv(): { uri?: string; dbName?: string } {
  for (const rel of ['.env', 'apps/api/.env']) {
    const abs = resolve(process.cwd(), rel);
    if (!existsSync(abs)) continue;
    const lines = readFileSync(abs, 'utf8').split(/\r?\n/);
    const getVal = (key: string): string | undefined => {
      const line = lines.find((l) => l.trim().startsWith(`${key}=`));
      if (!line) return undefined;
      let val = line.slice(line.indexOf('=') + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      return val || undefined;
    };
    const uri = getVal('MONGODB_URI');
    const dbName = getVal('MONGODB_DB_NAME');
    if (uri) return { uri, dbName };
  }
  return {};
}

export async function runCli(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  const flags = parseMigrateArgs(argv);
  const dotEnv = !process.env.MONGODB_URI ? loadEnvUriFromDotEnv() : {};
  const uri = process.env.MONGODB_URI || dotEnv.uri;
  const dbName = process.env.MONGODB_DB_NAME || dotEnv.dbName || 'snapprint';

  if (!uri) {
    console.error('MONGODB_URI is required to run schema migrations.');
    return 1;
  }

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000,
    ignoreUndefined: true,
    readPreference: 'primary',
  });

  try {
    await client.connect();
    const db = client.db(dbName);
    const results = await runMigrations(db, SCHEMA_MIGRATIONS, {
      execute: flags.execute,
      backupConfirmed: flags.backupConfirmed,
      checkOnly: flags.checkOnly,
      client,
    });

    console.log(JSON.stringify({ dbName, results }, null, 2));

    if (flags.checkOnly) {
      const incompatible = results.some(
        (r) => !r.plan.compatibleWithTargetSchema || r.plan.blockers.length > 0
      );
      return incompatible ? 2 : 0;
    }
    const blocked = results.some((r) => r.plan.blockers.length > 0);
    return blocked ? 2 : 0;
  } catch (err) {
    const msg = sanitizeLogText(err instanceof Error ? err.message : String(err));
    console.error(`Migration failed: ${msg}`);
    return 1;
  } finally {
    await client.close().catch(() => {});
  }
}

if (process.argv[1]?.endsWith('migrate-db.ts') || process.argv[1]?.endsWith('migrate-db.js')) {
  runCli().then((code) => process.exit(code));
}
