import { readdirSync, statSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { findDisplayGovernanceViolations } from './display-governance-rules';
import { findRequestGovernanceViolations } from './request-governance-rules';

const ROOT = process.cwd();
let failed = false;

function readSourceFiles(
  dir: string
): Array<{ path: string; content: string; relativePath: string }> {
  const results: Array<{ path: string; content: string; relativePath: string }> = [];
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return results;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    let stat: import('fs').Stats;
    try {
      stat = statSync(full);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      if (['node_modules', '.git', 'dist', 'build', '.next', 'out'].includes(entry)) {
        continue;
      }
      results.push(...readSourceFiles(full));
    } else if (stat.isFile() && /\.(ts|tsx|js|jsx)$/.test(entry)) {
      results.push({
        path: full,
        content: readFileSync(full, 'utf8'),
        relativePath: relative(ROOT, full),
      });
    }
  }
  return results;
}

// 1. The domain package must never import frontend or HTTP framework code.
//    It is pure business logic, independent of apps and frameworks.
const domainFiles = readSourceFiles(join(ROOT, 'packages/domain/src'));
const frameworkImport =
  /from\s+['"](next|fastify|react|react-dom|@snapprint\/web|@snapprint\/api)['"]/;
for (const file of domainFiles) {
  if (frameworkImport.test(file.content)) {
    console.error(
      `ARCHITECTURE VIOLATION: ${file.relativePath} imports a framework/frontend package. Domain must remain framework-independent.`
    );
    failed = true;
  }
}

// 2. Applications must import shared packages by package name
//    (@snapprint/contracts, @snapprint/domain), never via deep relative paths.
const appFiles = [
  ...readSourceFiles(join(ROOT, 'apps/web')),
  ...readSourceFiles(join(ROOT, 'apps/api')),
];
const deepRelativeImport = /from\s+['"]\.\.\/\.\.\/packages\//;
for (const file of appFiles) {
  if (deepRelativeImport.test(file.content)) {
    console.error(
      `ARCHITECTURE VIOLATION: ${file.relativePath} imports a shared package via a deep relative path. Use the package name instead.`
    );
    failed = true;
  }
}

// 3. Prohibited telemetry and error-monitoring SDKs (ADR 0003).
//    SnapPrint strictly enforces first-party pino logging and RFC 7807 problem details.
const prohibitedSdkImport = /from\s+['"](@sentry\/|datadog|@datadog\/|bugsnag|@bugsnag\/|newrelic)/;
const allSourceFiles = [
  ...domainFiles,
  ...appFiles,
  ...readSourceFiles(join(ROOT, 'packages/contracts/src')),
];
for (const file of allSourceFiles) {
  if (prohibitedSdkImport.test(file.content)) {
    console.error(
      `ARCHITECTURE VIOLATION: ${file.relativePath} imports a prohibited external monitoring SDK. ADR 0003 mandates first-party logging.`
    );
    failed = true;
  }
}

// 4. Zero Hardcoded Business Limits & Arbitrary Fleet Caps.
//    Tenant fleet limits and quotas must remain optional/unbounded unless explicitly configured.
const contractFiles = readSourceFiles(join(ROOT, 'packages/contracts/src'));
for (const file of contractFiles) {
  if (/maxActivePrinters.*\.default\(/.test(file.content)) {
    console.error(
      `HARDCODING VIOLATION: ${file.relativePath} defines hardcoded .default() on maxActivePrinters. Limits must be optional.`
    );
    failed = true;
  }
}

// 5. Zero Hardcoded Geographic & Studio Entity Defaults.
//    Multi-tenant repositories and schemas must not impose arbitrary hardcoded states, cities, or studio names.
const apiRepoFiles = readSourceFiles(join(ROOT, 'apps/api/src/repositories'));
for (const file of [...contractFiles, ...apiRepoFiles]) {
  if (
    /state:.*\.default\(['"]Telangana['"]\)/.test(file.content) ||
    /['"]Default City['"]/.test(file.content) ||
    /studio\?\.name\s*\|\|\s*['"]My Studio['"]/.test(file.content)
  ) {
    console.error(
      `HARDCODING VIOLATION: ${file.relativePath} contains hardcoded geographic or placeholder entity fallbacks.`
    );
    failed = true;
  }
}

// 6. Centralized display & paper format governance across frontend UI and API repositories.
const displayCheckedFiles = [
  ...readSourceFiles(join(ROOT, 'apps/web/app/components')),
  ...readSourceFiles(join(ROOT, 'apps/web/app/admin')),
  ...readSourceFiles(join(ROOT, 'apps/web/app/s')),
  ...readSourceFiles(join(ROOT, 'apps/web/src')),
  ...apiRepoFiles,
];
for (const file of displayCheckedFiles) {
  for (const violation of findDisplayGovernanceViolations(file.relativePath, file.content)) {
    console.error(`HARDCODING VIOLATION [${violation.rule}]: ${violation.message}`);
    failed = true;
  }
}

// 7. Database startup index & migration safety governance.
//    apps/api/src/db.ts must never perform destructive cleanup during startup ensureIndexes,
//    and apps/api/src/migrations/index.ts must maintain an explicit versioned migration registry.
const dbInitFile = readFileSync(join(ROOT, 'apps/api/src/db.ts'), 'utf8');
if (/\.(deleteMany|deleteOne|dropIndex|dropDatabase)\(/.test(dbInitFile)) {
  console.error(
    'GOVERNANCE VIOLATION: apps/api/src/db.ts performs destructive database operations at startup. Put data reconciliation in apps/api/src/migrations/.'
  );
  failed = true;
}
try {
  const migRegistry = readFileSync(join(ROOT, 'apps/api/src/migrations/index.ts'), 'utf8');
  if (!/export const SCHEMA_MIGRATIONS/.test(migRegistry)) {
    console.error(
      'GOVERNANCE VIOLATION: apps/api/src/migrations/index.ts must export SCHEMA_MIGRATIONS.'
    );
    failed = true;
  }
} catch {
  console.error('GOVERNANCE VIOLATION: Missing apps/api/src/migrations/index.ts registry.');
  failed = true;
}

for (const file of appFiles) {
  for (const violation of findRequestGovernanceViolations(file.relativePath, file.content)) {
    console.error(`REQUEST OWNERSHIP VIOLATION: ${violation}`);
    failed = true;
  }
}

// 8. Database null-safety: every MongoClient instantiation in apps/api/src must
//    pass MONGO_CLIENT_OPTIONS or ignoreUndefined: true to prevent BSON null coercion.
const apiSrcFiles = readSourceFiles(join(ROOT, 'apps/api/src'));
for (const file of apiSrcFiles) {
  const clientCalls = file.content.match(/new\s+MongoClient\([^)]*\)/g) ?? [];
  for (const call of clientCalls) {
    if (!/MONGO_CLIENT_OPTIONS|ignoreUndefined:\s*true/.test(call)) {
      console.error(
        `GOVERNANCE VIOLATION: ${file.relativePath} constructs MongoClient without MONGO_CLIENT_OPTIONS or ignoreUndefined: true (${call}).`
      );
      failed = true;
    }
  }
}

// 9. Browser-safe vs server-only domain boundary:
//    Browser-safe @snapprint/domain exports must remain free of Node built-ins and Buffer,
//    and apps/web must never import @snapprint/domain/server or wildcard @snapprint/domain.
const serverDomainAllowlist = new Set([
  'packages/domain/src/server.ts',
  'packages/domain/src/password.ts',
  'packages/domain/src/otp.ts',
  'packages/domain/src/signature-verification.ts',
  'packages/domain/src/smart-paper-layout-hash.ts',
]);
for (const file of domainFiles) {
  const rel = file.relativePath.replaceAll('\\', '/');
  if (serverDomainAllowlist.has(rel) || /\.test\.ts$/.test(rel)) continue;
  if (/from\s+['"]node:/.test(file.content) || /\bBuffer\b/.test(file.content)) {
    console.error(
      `BOUNDARY VIOLATION: ${rel} uses Node.js built-ins or Buffer outside server-only domain modules.`
    );
    failed = true;
  }
}
for (const file of readSourceFiles(join(ROOT, 'apps/web'))) {
  if (/from\s+['"]@snapprint\/domain\/server['"]/.test(file.content)) {
    console.error(
      `BOUNDARY VIOLATION: ${file.relativePath} imports server-only @snapprint/domain/server in web app.`
    );
    failed = true;
  }
  if (/import\s+\*\s+as\s+\w+\s+from\s+['"]@snapprint\/domain['"]/.test(file.content)) {
    console.error(
      `BOUNDARY VIOLATION: ${file.relativePath} uses wildcard namespace import from @snapprint/domain; use named imports.`
    );
    failed = true;
  }
}

if (failed) {
  console.error('\nNo Hardcoding & Boundary Check failed. Fix the violations listed above.');
  process.exit(1);
}
console.log(
  'No Hardcoding & Boundary Check OK: domain is framework-independent; apps import shared packages by name; no prohibited SDKs; zero hardcoding in schemas, repositories, and UI; managed requests use shared ownership.'
);
process.exit(0);
