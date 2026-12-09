import { reconcilePrintJobUniquenessMigration } from './001-reconcile-print-job-uniqueness.js';
import { reconcileCustomPaperSizeUniquenessMigration } from './002-reconcile-custom-paper-size-uniqueness.js';
import { removeAdminPrinterLocksMigration } from './003-remove-admin-printer-locks.js';
import { SchemaMigration } from './migration-runner.js';

export const SCHEMA_MIGRATIONS: readonly SchemaMigration[] = [
  reconcilePrintJobUniquenessMigration,
  reconcileCustomPaperSizeUniquenessMigration,
  removeAdminPrinterLocksMigration,
];

export * from './migration-lock.js';
export * from './migration-runner.js';
export * from './001-reconcile-print-job-uniqueness.js';
export * from './002-reconcile-custom-paper-size-uniqueness.js';
export * from './003-remove-admin-printer-locks.js';
