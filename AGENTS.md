# SnapPrint Contributor & Agent Engineering Instructions (SSOT)

This document is the **Single Source of Truth (SSOT)** for all coding agents and contributors working in the SnapPrint repository. All changes must comply with these standards.

## 0. Mandatory Reference-First Workflow (`ARCHITECTURE.md`)

- **Consult `ARCHITECTURE.md` first** at the start of every task—before auditing, investigating, debugging, refactoring, adding, modifying, or deleting code.
- Use `ARCHITECTURE.md` to locate the affected packages, routes, repositories, contracts, and end-to-end workflows, then verify against the targeted source files instead of re-scanning the entire repository.
- Update existing sections of `ARCHITECTURE.md` in place only when architectural responsibilities, file paths, contracts, collections, or integrations actually change (never for minor bug fixes, styling tweaks, or historical logs).

---

## 1. Core Architectural Model & Package Boundaries

SnapPrint is an engineering-first monorepo using `pnpm` workspaces:

- `packages/contracts`: SSOT for all DTOs, API payloads, and Zod schemas (`@snapprint/contracts`). TypeScript types are strictly inferred from Zod schemas (`z.infer<...>`).
- `packages/domain`: Pure business rules, calculations, permissions, and lifecycle state machines (`@snapprint/domain`). **Must remain 100% framework-independent** (zero imports from `next`, `fastify`, `react`, or application packages).
- `apps/api`: Fastify HTTP API backend. All direct database queries are encapsulated within `apps/api/src/repositories/`. Every tenant query mandates `studioId`.
- `apps/web`: Next.js 15 App Router frontend. Imports shared packages by name (`@snapprint/contracts`, `@snapprint/domain`), never via deep relative paths (`../../packages/`).
- `apps/print-service`: Native `.NET/C#` Windows Print Service (`SnapPrintService.exe`) for physical studio hardware spooling.

---

## 2. User Global Rules (Non-Negotiable)

1. **Small, Reviewable PRs**: One PR = one problem category.
2. **No Cross-Cutting Refactors**: Do not bundle unrelated cleanups into feature or fix tasks.
3. **No Business Logic Changes**: Preserve established state machines and domain calculations unless explicitly mandated by issue requirements.
4. **No API Contract Changes**: Maintain backward compatibility across DTOs and routes.
5. **No UI Redesigns**: Preserve visual branding, layouts, and component aesthetics.
6. **Build Gate**: Every change must cleanly pass `pnpm run build` and `pnpm test`.
7. **Scope Discipline**: If a task would exceed one PR, stop and ask.
8. **No Hardcoding & Boundary Governance**:
   - Tenant fleet limits (e.g. `maxActivePrinters`) and quotas must remain optional/unbounded without hardcoded `.default(...)` in schemas or arbitrary fallbacks in queries.
   - Never hardcode geographic regions (states/cities) or placeholder entity names in schemas, repositories, or forms.
   - All dynamic identifiers (e.g. custom paper sizes `cps_*`, studio IDs `std_*`) rendered in customer or operator UIs must resolve to friendly labels via designated resolver helpers (`resolveFormatLabel`, `formatStudioOptionLabel`).
   - Hardcoded localhost endpoints or developer URLs must never be embedded in production source code.
   - Enforced automatically via `pnpm check:governance` and `pnpm check:architecture`.

---

## 3. Permanent Line-Budget Governance

All source files (`.ts`, `.tsx`, `.js`, `.jsx`) must strictly comply with deterministic line budgets:

| File Category        | Maximum Lines | Classification Criteria                                   |
| :------------------- | :------------ | :-------------------------------------------------------- |
| **Page Shells**      | **100 lines** | Files named `page.tsx` under `apps/web/app/`              |
| **Custom Hooks**     | **150 lines** | Files prefixed with `use-` or named `*-hook.ts`           |
| **UI Components**    | **150 lines** | Interactive React `.tsx` files in `components/` or `app/` |
| **Backend Handlers** | **200 lines** | Route registration files in `apps/api/src/*-routes.ts`    |
| **Any Source File**  | **250 lines** | Absolute hard ceiling for any source file in monorepo     |

- **Zero-Baseline Ratchet Rule**: Legacy files exceeding granular sub-budgets are locked in `.line-budget-baseline.json`. New files must meet category budgets. Modified baseline files can only decrease in lines (ratchet down).

---

## 4. UI/UX & Responsive Standards (Mobile-First)

- **Mobile Viewport Zoom Prevention**: All text inputs, textareas, and select elements on mobile must have a minimum font size of `16px` (`text-base md:text-sm`) to prevent iOS Safari auto-zooming.
- **Dialog & Modal Standards**:
  - Present as responsive bottom sheets on mobile devices (`max-md:items-end`) and centered modals on desktop.
  - Mandate background body scroll locking (`useDialog` hook) while any modal is open.
  - Safe-area aware (`pb-safe`) and full touch-target height (minimum 44px for buttons).
- **No Overflow**: Guarantee zero horizontal layout overflow on mobile screens (320px–430px).

---

## 5. Prohibited Integrations & Observability Policy (ADR 0003)

- **Strictly Prohibited**: Third-party error-monitoring SaaS SDKs (Sentry, Datadog, Bugsnag, New Relic, etc.) are barred from client and server bundles.
- **Mandatory Observability**:
  - Fastify native structured logging (`pino`).
  - Standard RFC 7807 problem details for API error responses.
  - First-party health and readiness endpoints (`/health`, `/ready`).

---

## 6. Performance Engineering Standard (Issue #25)

- Reuse single pooled MongoDB client connection (`apps/api/src/db.ts`). Do not connect per request.
- Use explicit field projections (e.g. `{ _id: 0 }`) on all collection reads.
- Password hashing must use native Node.js `scrypt` locally without third-party auth network hops.
- Cryptographic verification (Razorpay, OTP verifiers) must use constant-time `crypto.timingSafeEqual`.
- Keep Next.js client bundles lean (< 110 kB shared initial JS).

---

## 7. Quality Gates & Validation Checklist

Before committing, run:

```bash
pnpm check:file-sizes       # Enforces file-type budgets & ratchet
pnpm check:architecture     # Enforces domain isolation & bans prohibited SDKs
pnpm check:governance       # Enforces zero-hardcoding & architecture boundary rules
pnpm typecheck              # Strict TypeScript checks across all workspaces
pnpm test                   # Full Vitest suite
pnpm build                  # Production builds for all apps and packages
pnpm lint                   # ESLint check
pnpm format                 # Prettier code formatting
```

---

## 8. Permanent Anti-Regression & Stabilization Standards (SSOT)

To prevent the recurrence of issues remediated during the comprehensive audit (Phases 01–14):

1. **Payment Reconciliation & Auto-Dispatch Safety**:
   - Never evaluate payment completion using `payment.amountMinor` alone. Always reconcile against `order.totalAmountMinor`.
   - Orders with `amount < order.totalAmountMinor` must remain in `PARTIALLY_PAID` status.
   - `autoDispatchOrderPrintJobs` must **strictly** be blocked unless the order is completely `PAID`.
2. **MongoDB Performance & Aggregation Over In-Memory Reductions**:
   - Never load unbounded collections into Node.js heap memory to calculate totals or metrics via `.toArray().reduce(...)`. Always execute server-side MongoDB aggregations (`$match`, `$group`, `$sum`).
   - Every collection read must declare explicit field projections (e.g. `{ projection: { _id: 0 } }`).
   - All list queries across API routes and admin tables must implement pagination (`limit`, `skip`).
3. **UI/UX & Accessibility Standards**:
   - Action buttons must use clean, professional B2B typography without casual emojis (`💰`, `🖨️`, `📦`, `🔄`).
   - All form inputs and textareas must be explicitly bound to `<label htmlFor="id">` via `<input id="id">` for WCAG 2.1 AA accessibility.
   - Never wrap in-page tabs or view sections in pseudo-modals with scroll-locking overhead. Reserve true dialogs for blocking confirmations.

### 8.4. Print Dispatch Idempotency & Concurrency Safety

- All applicable payment, webhook, counter settlement and operator Start Print workflows must converge on the authoritative print dispatch implementation.
- Print dispatch must remain strictly blocked unless the order is fully `PAID`.
- Enforce one logical print job per `(studioId, orderId, itemId)` through a MongoDB unique compound index.
- Never rely exclusively on application-level existence checks for concurrency protection.
- Use atomic database operations and idempotent repository methods for concurrent mutations.
- Handle expected duplicate-key conflicts explicitly without suppressing unrelated database errors.
- Failed-job retries and requeues must reuse existing logical print jobs according to the established lifecycle.
- Dispatch markers such as `jobsDispatchedAt` must not prevent recovery from interrupted or partially completed multi-item dispatch.
- Never mark dispatch as complete without verifying that all expected order items have corresponding logical print jobs.
- Every tenant-scoped print job lookup, mutation, retry and claim must include `studioId`.

### 8.5. Native Windows Print Service Safety

- Preserve atomic job claiming, agent ownership, tenant isolation and validated lifecycle transitions.
- Never automatically reprint a job when its physical printing outcome is uncertain.
- Distinguish document download failures, spooler submission failures, successful spooler submission and lost completion acknowledgements.
- Ambiguous physical printing outcomes must follow an explicit reconciliation or operator-confirmation workflow.
- Native agent communication must remain aligned with `@snapprint/contracts`.
- Native source or communication contract changes must include compatibility assessment, appropriate versioning, rebuilding, packaging and release validation.
- Frontend-only or backend-only changes must not trigger unnecessary native agent version increments or rebuilds.
- Successful compilation or packaging must never be treated as proof of successful release publication.

### 8.6. Real Database Regression Testing

- In-memory database mocks must not be the sole validation mechanism for database-dependent correctness.
- Changes involving unique indexes, transactions, atomic mutations, concurrency, migrations or tenant isolation must include isolated real MongoDB integration tests.
- Database integration tests must verify actual MongoDB behavior, including duplicate-key rejection and atomic operation semantics.
- Historical data fixtures must be included when introducing new database constraints.
- Regression tests must cover interrupted operations, repeated requests and relevant failure-recovery scenarios.
- Automated tests must never execute destructive operations against production databases.
- Never weaken meaningful test assertions merely to satisfy CI.

---

## 9. Permanent Database Migration & Production Deployment Governance

### 9.1. Database Schema and Index Compatibility

- Every database schema, collection, unique index or persisted business invariant change must include an existing-data compatibility assessment.
- Before introducing a unique index, verify existing records for duplicate combinations, missing fields, null values and incompatible historical data.
- Incompatible database changes must include a reviewed migration strategy before deployment.
- Never assume that successful compilation, unit tests or clean test databases establish production data compatibility.
- Preserve existing database constraints unless a reviewed architectural change explicitly requires modification.
- All application database queries must remain encapsulated within repositories. Migration and database infrastructure responsibilities must follow the established architecture.

### 9.2. Migration Execution Standards

Database migrations must be:

- Versioned and uniquely identifiable.
- Deterministic and idempotent.
- Auditable and recoverable.
- Dry-run by default for potentially destructive reconciliation.
- Protected against concurrent execution.
- Validated before and after execution.
- Compatible with the approved deployment and rollback strategy.

Additional mandatory requirements:

- Reuse existing migration infrastructure before introducing new implementations.
- Never perform destructive data reconciliation during normal API startup.
- Never silently delete, overwrite or discard historical production records.
- Preserve relevant order, payment, print job and audit history.
- Require verified backups before potentially destructive production migrations.
- Revalidate migration assumptions against current authoritative database state immediately before execution.
- Prevent conflicting writes from older application instances and connected agents during incompatible migrations.
- Production migration execution requires explicit authorization.
- Do not introduce unnecessary migration frameworks or runtime dependencies.

### 9.3. Database Initialization and Startup Safety

- Keep database initialization and index declarations strict, deterministic and centralized.
- Never suppress index creation failures merely to allow API startup.
- Provide actionable structured diagnostics for incompatible database state.
- Readiness must accurately reflect whether required database constraints and dependencies are available.
- Avoid expensive full-collection scans during routine API startup or request processing.
- Reuse the established pooled MongoDB connection architecture.

### 9.4. Production Deployment Compatibility

Before deploying database-dependent changes, verify:

- Existing production data compatibility.
- Required migration completion.
- Database index compatibility.
- Environment configuration.
- Frontend and backend API compatibility.
- Shared/contracts compatibility.
- Native Windows Print Service compatibility.
- Safe deployment ordering.
- Rollback compatibility.

Use deployment preflight checks appropriate to the existing hosting infrastructure.

Never expose production credentials to untrusted CI workflows.

Never disable health checks, security checks, database constraints or migration safeguards merely to obtain a successful deployment.

### 9.5. Deployment and Release Verification

A successful build, passing CI workflow or merged PR does not independently establish production readiness.

Production deployment verification must include, wherever applicable:

- Actual deployed commit verification.
- Successful API startup.
- `/health` and `/ready` verification.
- Database migration and index verification.
- Frontend-to-backend communication.
- Authentication and session compatibility.
- Native agent release metadata and download verification.
- Published executable version and checksum verification.
- Relevant end-to-end smoke tests.

Native release versions, assembly metadata, published assets, backend download configuration and frontend download references must remain synchronized.

Live payment and physical printing tests require appropriate authorization.

### 9.6. Production Failure Recovery

When production deployment fails:

- Identify the first actual failure from deployment or runtime logs.
- Compare the last successful deployment with the first failing commit.
- Investigate the root cause before retrying deployment.
- Distinguish build failures, startup failures, migration failures and runtime failures.
- Implement the smallest architecture-compliant corrective change.
- Use a dedicated hotfix branch when appropriate.
- Preserve production data and existing business behavior.
- Do not blindly redeploy, rollback, reset databases or remove constraints.

### 9.7. Scope Discipline and Approval Boundaries

- One PR must address one problem category.
- Production hotfixes must not include unrelated architectural refactoring, UI redesign or performance optimization.
- If preventive improvements exceed the approved PR scope, propose separate follow-up PRs and obtain approval.
- Do not blindly commit, push, merge, publish releases, execute production migrations or redeploy.
- Before requesting approval, report actual validation results, affected files, remaining risks, migration requirements and deployment readiness.
- Audit affected code for dummy, legacy, orphaned, alien, duplicate, disconnected and unnecessary implementations within the approved scope.
- Do not claim permanent resolution without regression tests and supporting verification.
- Update `ARCHITECTURE.md` only when authoritative architectural responsibilities, paths, contracts, collections or integrations change.

---

## 9. Database Schema, Unique Index & Migration Governance (Mandatory)

Any change to [apps/api/src/db.ts](file:///C:/Users/Administrator/Desktop/SnapPrint/apps/api/src/db.ts) unique indexes, required compound keys, or persistence invariants must satisfy every gate below **before** merging or rolling out to production:

1. **Historical Compatibility & Non-Destructive Startup**:
   - `ensureIndexes()` in `apps/api/src/db.ts` must remain purely declarative and non-destructive (zero `deleteMany`, `deleteOne`, `dropIndex`, or automatic data cleanup on API startup, enforced by `pnpm check:governance`).
   - Assess all target production collections for duplicates or missing/null key fields before introducing a unique index.
2. **Versioned, Auditable Migration Script**:
   - Register an idempotent migration in `apps/api/src/migrations/` (`SCHEMA_MIGRATIONS` ledger in `_schema_migrations`, lock in `_migration_locks`) supporting default `--dry-run`, read-only `--check-only` preflight, `--execute --confirm-backup`, archival before removal, active-lease safety guards, and post-migration index verification.
3. **Real MongoDB Regression Tests**:
   - Mock DB tests alone are insufficient for index or concurrency changes. Include isolated real MongoDB tests (`*.mongo.test.ts`, strictly guarding against non-test URIs/DBs) proving pre-migration `ensureIndexes()` fails on historical incompatible rows and succeeds cleanly after reconciliation.
4. **Deployment Sequencing, Rollback & Contracts**:
   - Verify `@snapprint/contracts` and native `.NET` agent DTO compatibility before rollout.
   - Because Render has no automated pre-deploy migration hook on this plan, execute verified backup + `pnpm db:migrate:check` / `--dry-run` + approved `--execute --confirm-backup` **prior to** rolling out incompatible API index code, then validate `/health`, `/ready`, and affected endpoints. Keep archive collections/snapshots intact for deterministic rollback.
