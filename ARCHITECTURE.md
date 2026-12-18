# SnapPrint — Living Architecture Reference

> **Purpose:** Concise, authoritative navigation and architecture map of the current SnapPrint monorepo (`@snapprint/*`). Read the relevant section before auditing, debugging, or modifying code. The actual source files remain the final implementation authority.

---

## 1. Technology Stack & Architectural Patterns

- **Monorepo:** `pnpm@11.2.2` workspaces (`pnpm-workspace.yaml`: `apps/*`, `packages/*`), Node.js `>=24`, TypeScript `~5.8.0`.
- **Frontend (`apps/web`):** Next.js 15 App Router (`react@19.1.0`), client-side `fetch` API modules (`apps/web/src/*-client.ts`), custom React hooks, responsive mobile-first CSS/inline style modules.
- **Backend API (`apps/api`):** Fastify 5 (`fastify@5.2.0`) HTTP server with `@fastify/cors`, `@fastify/cookie`, `@fastify/multipart` (50 MB / 1 file limit), `@fastify/rate-limit`, structured `pino` logging (token/cookie redaction), RFC-style structured errors (`error-handler.ts`). Storefront request logs include stage timings and counts for authentication, upload receipt, inspection, storage, order admission, pricing and composition (`storefront-performance.ts`).
- **Database:** Official `mongodb@7.9.1` driver with a single pooled `MongoClient` (`apps/api/src/db.ts`); isolated in-memory `mock-db.ts` for fast Vitest unit tests plus real MongoDB integration suites (`*.mongo.test.ts` via CI `mongo:7` service or local `mongodb-memory-server`). Versioned schema migrations live in `apps/api/src/migrations/`.
- **Shared Packages:**
  - `@snapprint/contracts` (`packages/contracts`): Single Source of Truth (SSOT) for Zod v4 schemas, DTOs, enums, and inferred types (`z.infer`).
  - `@snapprint/domain` (`packages/domain`): 100% framework-independent pure business rules, state machines, pricing, routing, and crypto verifiers.
- **Workstation Print Service:**
  - `@snapprint/print-service` (`apps/print-service`): Native C# / .NET Framework 4.0+ Win32/WinForms Windows Print Service & System Tray app (`SnapPrintService.exe`), compiled with `csc.exe`.
- **Governance & Boundaries:**
  - `packages/domain` cannot import `next`, `fastify`, `react`, or app packages (`scripts/check-architecture-boundaries.ts`).
  - Apps import shared packages strictly by package name (`@snapprint/*`), never deep relative paths.
  - Third-party error SaaS SDKs (Sentry, Datadog, Bugsnag, New Relic) are prohibited (ADR 0003).
  - Source-file line ceilings (`scripts/check-file-sizes.ts`, grandfathered via `.line-budget-baseline.json`): `page.tsx` ≤ 100, hooks ≤ 150, UI components ≤ 150, API `*-routes*.ts` ≤ 200, hard ceiling ≤ 250.
  - `scripts/check-architecture-boundaries.ts` enforces domain isolation, package-name imports, prohibited SDK bans, zero-hardcoding rules, and `MongoClient` `ignoreUndefined: true` / `MONGO_CLIENT_OPTIONS` usage across `apps/api/src`.
  - `scripts/request-governance-rules.ts` checks web app sources for direct access to managed reads, component-owned API polling, raw HTTP and duplicate SSE owners. Managed read responses use the applicable shared contract at the web-client boundary.
  - Frontend UI state and interaction stay in `apps/web`; cross-layer types and schemas stay in `packages/contracts`; reusable business calculations stay in `packages/domain`.
  - Backend APIs and repositories remain authoritative for validation, pricing, order state and tenant-scoped persistence. The Windows Print Service remains a physical spooling client and must not become a second backend or pricing authority.

---

## 2. Workspace & Directory Structure

| Path                  | Package / Role             | Key Contents                                                                                                                                                         |
| :-------------------- | :------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/contracts/` | `@snapprint/contracts`     | `src/index.ts` re-exporting Zod schemas & types for auth, tenant, assets, orders, payments, printers, subscriptions, admin                                           |
| `packages/domain/`    | `@snapprint/domain`        | `src/index.ts` re-exporting pure domain logic (RBAC, state machines, pricing, routing, PDF/image inspection, OTP/scrypt)                                             |
| `apps/api/`           | `@snapprint/api`           | `src/index.ts` (Fastify bootstrap), `*-routes.ts` (HTTP handlers), `plugins/` (auth/tenant), `repositories/` (MongoDB DAL), `email/`, `payment/`, `storage/`, `cli/` |
| `apps/web/`           | `@snapprint/web`           | `app/` (Next.js pages, `components/`, `hooks/`, `admin/`, `s/[slug]/`), `src/` (typed API clients, auth helpers, Vitest UI tests)                                    |
| `apps/print-service/` | `@snapprint/print-service` | `src/*.cs` (native Windows Service + WinForms Setup/Tray + Win32/WinRT PDF spooler), `build.ps1`, `build.ts`                                                         |
| `scripts/`            | Repo tooling               | `check-file-sizes.ts`, `check-architecture-boundaries.ts`, `clean.ts`                                                                                                |
| `docs/`               | Static docs & ADRs         | `architecture/overview.md`, `decisions/0001..0004`                                                                                                                   |

---

## 3. Shared Contracts & Cross-App Dependencies

All cross-boundary validation and types live in `packages/contracts/src/` (re-exported via `index.ts`):

- **Core & Responses:** `schemas.ts` (`StudioIdSchema`, `StudioSlugSchema`, `PaperSizeSchema`, `PrintRatesSchema`, `OrderStatusSchema`, etc.), `response.ts` (`ApiResponseSchema`).
- **Tenancy & Onboarding:** `tenant.ts` (`StudioSchema`, `StudioSettingsSchema`, `PublicStudioSchema`, `StudioPublicCapabilitiesSchema`), `shop-onboarding.ts` (`CreateStudioRequestSchema`, `UpdateStudioSettingsRequestSchema`, `VerifyRazorpayRequestSchema`), `workspace.ts` (`StudioMetricsSchema`, `InviteStaffRequestSchema`).
- **Identity & Sessions:** `identity.ts` (`UserSchema`, `UserRoleSchema`, `PermissionSchema`, `UserMembershipSchema`, `AuthResponseSchema`, `LoginRequestSchema`), `otp.ts` (`RequestOwnerLoginOtpRequestSchema`, `VerifyOwnerLoginOtpRequestSchema`, `RequestOwnerRegistrationOtpRequestSchema`, `VerifyOwnerRegistrationOtpRequestSchema`, `OtpDispatchResponseSchema`), `session.ts` (`CustomerQrSessionSchema`, `CustomerSessionResponseSchema`), `deleted-users.ts`.
- **Assets & Orders:** `assets.ts` (`UploadIntentRequestSchema`, `UploadIntentResponseSchema`, `PhotoAssetSchema`, `UploadLimits`), `print-options.ts` (shared paper and print settings), `smart-paper.ts` (millimetre-based placement layouts and immutable snapshots), `document-print.ts` (`QuoteRequestSchema`, `QuoteResponseSchema`, `OrderSubmissionRequestSchema`, `OrderRecordSchema`, `OrderStatusUpdateRequestSchema`, `OrderListResponseSchema`).
- **Payments & Subscriptions:** `payment.ts` (`PaymentInitiateRequestSchema`, `PaymentInitiateResponseSchema`, `PaymentVerifyRequestSchema`, `CounterPaymentRequestSchema`, `PaymentRecordSchema`, `PaymentHistoryResponseSchema`), `subscription.ts` (`SubscriptionSchema`, `SubscriptionPlanSchema`, `DEFAULT_PLAN_PRICES_PAISE`, `PLAN_DURATIONS_DAYS`).
- **Printers & Agents:** `printer-core.ts`, `printer-agent.ts`, `printer.ts` (capabilities, telemetry, config, print jobs), `printer-registration.ts`, `operator-fleet.ts` (operator fleet, devices, and paper size read responses).
- **Platform Admin:** `platform-admin.ts`, `platform-admin-printer.ts`.

Dependency graph:

- `packages/domain` → `@snapprint/contracts`
- `apps/api`, `apps/web` → `@snapprint/contracts` + `@snapprint/domain`
- `apps/print-service` (C#) → communicates strictly over HTTP/JSON with `apps/api` `/agent/*` & `/downloads/windows-service/*` endpoints.

No implementation may add a parallel frontend, backend, pricing, layout or print-dispatch pipeline. Existing components, hooks, routes, repositories, services and domain helpers must be reused or narrowly extended before introducing anything new. New behavior requires explicit owner approval and must remain within the approved architectural responsibility.

---

## 4. Pure Domain Logic (`packages/domain/src/`)

- **Tenancy & RBAC:** `tenancy.ts` (`assertTenantOwnership`, `canAccessStudio`, `TenantIsolationViolationError`), `permissions.ts` (`ROLE_PERMISSIONS`, `hasPermission`, `canPerformAction` for `platform_admin`, `studio_owner`, `studio_staff`), `studio-url.ts`.
- **Identity & Auth Primitives:** `password.ts` (Node `crypto.scrypt` hashing/verification), `otp.ts` (`generateSecureOtp`, `hashOtpVerifier`, `verifyOtp`, `calculateOtpExpiry`), `session.ts` (`calculateSessionExpiry`, `isSessionActive`), `user-lifecycle.ts`, `mobile-validator.ts`, `address-validator.ts`.
- **Upload & File Inspection:** `upload-policy.ts`, `storage-key.ts` (`buildPrivateStorageKey`: `studios/{studioId}/{sessionId}/{assetId}/{filename}`), `image-inspector.ts`, `pdf-inspector.ts`, `page-range.ts`.
- **Pricing, Payment & Order Lifecycle:**
  - `print-pricing.ts` (`calculateOrderQuote`), `smart-paper-layout.ts` / `smart-paper-layout-validation.ts` / `smart-paper-output-groups.ts` / `smart-paper-card-framing.ts` (confirmed placement generation, output groups, standard card framing, validation and hashing), `smart-paper-pricing.ts` (final-layout pricing through shared print rates), `print-geometry.ts`, `format-size-label.ts` (`resolveFormatLabel`, `formatStudioOptionLabel`).
  - `payment-calculator.ts` (`deriveOrderPaymentStatus`, `validatePaymentAttempt` — reconciles against `order.totalAmountMinor` so partial payments stay `PARTIALLY_PAID`), `signature-verification.ts` (constant-time `crypto.timingSafeEqual` for Razorpay payment/webhook HMACs).
  - `print-authorization.ts` (`canAuthorizePrint`, `canAccessOrderDocumentPreview`), `document-retention.ts` (`DOCUMENT_RETENTION_HOURS = 24`, `calculateDocumentExpiry`, `isDocumentAccessible`, `resolveDocumentRetentionDisplay`), `order-state-machine.ts` (`canTransitionOrderStatus`: `submitted -> processing -> ready -> completed` or `-> cancelled`; `canConfirmCustomerHandover`; `canDeleteOrderDocument`).
- **Shop, Subscription & Printer Routing:**
  - `shop-lifecycle.ts` (`onboarding | active | suspended | closed`), `subscription-policy.ts` (`isSubscriptionActive`, `evaluateStorefrontCheckoutAvailability`).
  - `printer-eligibility.ts` (`isPrinterEligible`, `doesPrinterAcceptColorMode`, `doesPrinterSupportDuplexForSize`, `computeRoutingTierRank`), `printer-routing.ts` (`resolvePrinterForJob`, `createPrintJobsForOrder`, `generatePairingCode`, `canRedeemPairingKey`), `printer-telemetry.ts`.

---

## 5. Backend API (`apps/api/src/`)

### Bootstrap, Middleware & Security

- **Entry (`index.ts`):** Loads `config.ts`, initializes `createEmailService` and `initializeStorageService`, registers security headers (`security-headers.ts`), CORS (`cors.ts`), rate limiting, signed cookies, multipart, `tenantPlugin`, `sessionPlugin`, all route modules, connects MongoDB (`db.ts`), and starts the 1-minute document retention cleanup worker (`document-cleanup-worker.ts` + `document-cleanup-batch.ts` + `document-lifecycle.ts`) with graceful `SIGINT`/`SIGTERM` shutdown.
- **Auth & Tenant Plugins:**
  - `plugins/tenant.ts`: `extractValidatedTenantId` & `requireTenant` extract and validate `x-studio-id` header or `:studioId` param (rejects conflicts).
  - `plugins/session.ts`: `createRequireCustomerSession` verifies HMAC-signed customer QR bearer/`x-session-token` (`session-token.ts`) and enforces `assertTenantOwnership`.
  - `plugins/authorization.ts`: `authenticateOperator` validates `HttpOnly` operator session cookie (`auth-utils.ts`) via SHA-256 hashed token in `operator_sessions` (reused by `/auth/me`); `requireOperatorAuth`, `requirePlatformAdminAuth`, `requireStudioPermission(permission)` resolve studio membership and `studio.status` (blocks `suspended`/`closed`).
  - `plugins/agent-auth.ts`: `authenticateAgentDevice` authenticates `/agent/*` requests via `x-device-token` header against `agent_devices` (`DEVICE_UNAUTHORIZED` / `DEVICE_UNBOUND`).
- **Error Handling & Health:** `error-handler.ts` (`handleApiError` redacts MongoDB URIs/tokens/secrets via `sanitizeLogText` & `sanitizePath`); `health.ts` (`GET /health`, `GET /ready` with DB ping).

### Route Handlers (`*-routes*.ts`, `auth.ts`)

- **Auth & Profile:**
  - `auth.ts`: `POST /auth/login` (legacy/test scrypt + lockout), `POST /auth/logout`, `GET /auth/me`.
  - `auth-login-otp-routes.ts`: `POST /auth/login/otp/request`, `POST /auth/login/otp/verify` (CSRF origin check, rate-limited, Email OTP).
  - `auth-registration-routes.ts`: `POST /auth/register`, `POST /auth/register/verify`.
  - `user-profile-routes.ts`: `PATCH /auth/profile`, `POST /auth/profile/close-account`.
- **Public Storefront & Customer Sessions:**
  - `public-routes.ts`: `GET /public/studios/:slug` (live availability, derived printer capabilities, effective rates, sanitized payment flags), `POST /public/studios/:slug/sessions` (120-min QR session + signed token).
  - `asset-routes.ts`: `POST .../assets/intent`, `POST .../assets/upload` (inspects magic bytes/PDF pages via `asset-inspector.ts`), `GET .../assets`, `GET .../assets/:assetId/preview`, `DELETE .../assets/:assetId`.
  - `order-routes.ts`: `POST .../quote`, `POST .../orders` (idempotent via `idempotencyKey`), `GET .../orders/:orderId`.
  - `payment-routes.ts`: `POST /public/studios/:slug/orders/:orderId/pay/initiate`, `POST .../pay/verify`, `GET .../payments` (resolves studio-specific or fallback Razorpay via `payment-studio-gateway.ts`, `payment-verification-guards.ts`, & `payment-sync.ts`).
- **Studio Operator & Fulfillment:**
  - `studio-routes.ts`: `GET /operator/studios`, `GET /studios/:studioId`, `PATCH /studios/:studioId/settings`.
  - `studio-onboarding-routes.ts`: `POST /studios`, `GET /studios/me`, `POST /studios/:studioId/activate`.
  - `studio-settings-routes.ts`: `PATCH /studios/:studioId`, `POST /studios/:studioId/verify-razorpay`.
  - `studio-workspace-routes.ts`: `GET /studios/:studioId/metrics`, `GET/POST /studios/:studioId/staff`, `POST .../staff/invite`, `DELETE .../staff/:staffId`, `PATCH .../profile`.
  - `order-routes-operator.ts`: `GET /studios/:studioId/orders` (paginated), `PATCH /studios/:studioId/orders/:orderId/status` (calls `order-refund-helper.ts` on cancel; `order-dispatch-helper.ts` when transitioning to `processing` only if `PAID`).
  - `order-document-routes.ts`: `GET /studios/:studioId/orders/:orderId/documents/:assetId/preview`, `DELETE .../documents/:assetId` (post-handover purge).
  - `order-retry-routes.ts`: `POST /studios/:studioId/orders/:orderId/retry-print`.
  - `payment-routes-operator.ts`: `POST /studios/:studioId/orders/:orderId/payments/counter`, `GET .../payments` (auto-dispatches print jobs once `PAID`).
  - `subscription-routes.ts`: `GET /studios/:studioId/subscription`, `GET .../plans`, `POST .../trial`, `POST .../order`, `POST .../verify` (checkout orchestration in `subscription-checkout.ts`).
- **Printers, Devices & Agent Endpoints:**
  - `printer-routes.ts`: `POST /studios/:studioId/agent/pairing-keys`, `GET /studios/:studioId/printers`, `PATCH .../role`, `DELETE .../printers/:printerId`, `POST /studios/:studioId/jobs/:jobId/requeue`.
  - `printer-device-routes.ts`: `GET /studios/:studioId/devices`, `POST .../devices/:deviceId/revoke`, `DELETE .../devices/:deviceId`.
  - `printer-capability-routes.ts`: `PATCH .../capabilities/confirm`, `POST .../devices/:deviceId/unbind`, `GET/POST/DELETE/PATCH .../paper-sizes`.
  - `printer-config-routes.ts`: `PATCH /studios/:studioId/printers/:printerId/configuration`, `PATCH /studios/:studioId/paper-sizes/:id`.
  - `printer-agent-routes.ts`: `POST /agent/enroll`, `POST /agent/sync-printers`, `POST /agent/heartbeat`.
  - `printer-agent-registration-routes.ts`: `GET /agent/printers`, `POST /agent/printers/register`, `DELETE /agent/printers/:printerId`.
  - `printer-job-routes.ts`: `GET /agent/jobs/pending` (atomic lease claim + subscription entitlement check), `GET /agent/jobs/:jobId/document`, `POST /agent/jobs/:jobId/status` (auto-transitions order to `ready` when all sibling jobs complete).
- **Webhooks & Downloads:**
  - `webhook-routes.ts`: `POST /webhooks/razorpay` (raw-body HMAC verify, idempotent `webhook_events` dedup, reconciles order payments + auto-dispatch and subscription renewals).
  - `native-service-download-routes.ts` (`/downloads/windows-service/*`): proxies/resolves GitHub Releases via `github-release-client.ts`.
- **Platform Admin (`/admin/*`, `requirePlatformAdminAuth`):**
  - `platform-admin-routes.ts`: `/admin/metrics`, `/admin/studios`, `/admin/users`, `/admin/audit-logs`, `/admin/studios/:studioId/status`, `/admin/users/:userId/status`, `/admin/studios/:studioId/details`, `/admin/studios/:studioId/subscription`.
  - `platform-admin-plans-routes.ts`: `GET/POST /admin/plans`, `PUT/DELETE /admin/plans/:planId`, `POST /admin/studios/:studioId/subscription/notify` (`platform-subscription-notify.repository.ts`).
  - `platform-admin-printer-routes.ts`: `GET/PATCH /admin/studios/:studioId/printers*`.
  - `platform-admin-paper-routes.ts`: `POST/PATCH/DELETE /admin/studios/:studioId/paper-sizes*`, `PATCH /admin/studios/:studioId/print-settings`.
  - `platform-admin-reports-routes.ts`: `GET /admin/studios/:studioId/reports/{summary,orders,print-jobs}`.
  - `platform-admin-deleted-users-routes.ts`: deleted-user archive/restore endpoints.
- **CLI:** `cli/provision-platform-admin.ts` (`pnpm admin:provision`), `cli/migrate-db.ts` (`pnpm db:migrate:dry-run`, `pnpm db:migrate:check`, `pnpm db:migrate --execute --confirm-backup`).

### Services & Integrations (`apps/api/src/`)

- **Email (`email/`):** `createEmailService` selects `Msg91EmailService` (`msg91-email-service.ts`), `ZeptoMailEmailService` (`email-service.ts`), or test-only `MemoryEmailService`; templates in `email-templates.ts`.
- **Storage (`storage/`):** When `S3_BUCKET_NAME` and `AWS_REGION` are set, new uploads and Smart Paper PDFs use `S3StorageService` with the AWS SDK's credential chain. Persisted keys marked with `s3/` route reads and deletes to S3. Unmarked keys use the existing storage configuration (Cloudinary, local disk in production, or memory in development and tests). Keep the original provider configured for retained files after enabling S3.
- **Payments (`payment/`):** `createPaymentGatewayService` & `resolveEffectiveGateway` (`gateway-service.ts`) instantiate `RazorpayGatewayService` (live/test REST + HMAC verification + refunds) or dev/test `MockPaymentGatewayService`.

---

## 6. Repositories & Database Structure (`apps/api/src/repositories/` & `db.ts`)

All MongoDB access is encapsulated in `apps/api/src/repositories/` using `{ projection: { _id: 0 } }`, pagination on lists, server-side aggregations for metrics/reports, and `studioId` tenant filters. Indexes and TTLs are ensured in `apps/api/src/db.ts`.

| Collection                                | Repository Module(s)                                                                                                                                                                                  | Key Indexes / TTL                                                                                                                                                                                      |
| :---------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `studios`                                 | `studio.repository.ts`, `studio-onboarding.repository.ts`, `platform-studio-details.repository.ts`                                                                                                    | Unique `id`, unique `slug`, `status`                                                                                                                                                                   |
| `users`                                   | `user.repository.ts`, `user-profile.repository.ts`, `platform-user-admin.repository.ts`, `deleted-users.repository.ts`                                                                                | Unique `id`, unique `email`                                                                                                                                                                            |
| `user_memberships`                        | `membership.repository.ts`, `studio-staff.repository.ts`                                                                                                                                              | Compound unique `{ userId, studioId }`, `studioId`                                                                                                                                                     |
| `operator_sessions`                       | `operator-session.repository.ts`                                                                                                                                                                      | Unique `sessionId`, `{ userId, status }`, TTL `expiresAt`                                                                                                                                              |
| `email_otps`                              | `otp.repository.ts`                                                                                                                                                                                   | Unique `id`, `{ email, intent, status }`, TTL `expiresAt`                                                                                                                                              |
| `qr_sessions`                             | `session.repository.ts`                                                                                                                                                                               | Unique `sessionId`, `studioId`, TTL `expiresAt`                                                                                                                                                        |
| `photo_assets`                            | `photo-asset.repository.ts`, `customer-upload.repository.ts`, `photo-asset-retention.repository.ts`, `photo-asset-cleanup.repository.ts`                                                              | Unique `assetId`, `{ studioId, sessionId }`, `{ studioId, assetId }`, `{ deletionStatus, expiresAt, nextDeletionAttemptAt }`, sparse `deletionLockUntil`                                               |
| `worker_leases`                           | `photo-asset-retention.repository.ts` (`document-cleanup-worker.ts`)                                                                                                                                  | Unique `leaseId` (distributed coordination for document cleanup, upload admission and Smart Paper submission)                                                                                          |
| `orders`                                  | `order.repository.ts`, `order-retention.repository.ts`, `order-sanitizer.ts`, `studio-metrics.repository.ts`                                                                                          | Unique `{ studioId, orderId }`, unique `{ studioId, idempotencyKey }`, `{ studioId, status, createdAt }`, `{ studioId, 'items.assetId' }`                                                              |
| `payments`                                | `payment.repository.ts`                                                                                                                                                                               | Unique `{ studioId, paymentId }`, `{ studioId, orderId, createdAt }`, sparse `gatewayOrderId`                                                                                                          |
| `webhook_events`                          | `webhook.repository.ts`                                                                                                                                                                               | Unique `eventId` (replay dedup)                                                                                                                                                                        |
| `studio_printers`                         | `printer.repository.ts`, `printer-liveness.repository.ts`, `printer-sync.repository.ts`, `printer-config.repository.ts`, `printer-allowance.repository.ts`, `printer-pricing-admission.repository.ts` | Unique `{ studioId, id }`, `{ studioId, role, status }`                                                                                                                                                |
| `studio_paper_sizes`                      | `custom-paper-size.repository.ts`, `platform-admin-paper-size.repository.ts`                                                                                                                          | Unique `{ studioId, id }`, `{ studioId, printerId, isEnabled }`                                                                                                                                        |
| `agent_devices`                           | `agent-device.repository.ts`                                                                                                                                                                          | Unique `deviceToken`, unique `deviceId`, `{ studioId, status, lastHeartbeatAt }`                                                                                                                       |
| `agent_pairing_keys`                      | `agent-device.repository.ts`                                                                                                                                                                          | Pairing code lifecycle (`active` / `consumed` / `expired` / `revoked`)                                                                                                                                 |
| `print_jobs`                              | `print-job.repository.ts`, `print-job-claim.repository.ts`, `print-job-dispatch.repository.ts`, `print-job-retention.repository.ts`                                                                   | Unique `jobId`, unique `{ studioId, jobId }`, unique `{ studioId, orderId, itemId }`, `{ studioId, status, createdAt }`, `orderId`, `{ studioId, claimedByDeviceId }`, `{ studioId, assetId, status }` |
| `print_jobs_duplicates_archive`           | `migrations/001-reconcile-print-job-uniqueness.ts`                                                                                                                                                    | Unique `{ migrationId, jobId }`, `{ studioId, orderId, itemId }` (archived superseded duplicates)                                                                                                      |
| `_schema_migrations` / `_migration_locks` | `migrations/migration-runner.ts`, `migrations/migration-lock.ts`                                                                                                                                      | Unique `migrationId`, unique `lockId` (versioned migration history & concurrency lock)                                                                                                                 |
| `subscriptions`                           | `subscription.repository.ts`, `platform-subscription-override.repository.ts`                                                                                                                          | Unique `studioId`                                                                                                                                                                                      |
| `subscription_orders`                     | `subscription.repository.ts`, `subscription-order.repository.ts`                                                                                                                                      | Unique `gatewayOrderId`, sparse unique `gatewayPaymentId`, `{ studioId, createdAt }`                                                                                                                   |
| `subscription_plans`                      | `platform-plans.repository.ts`                                                                                                                                                                        | Unique `id`, `isActive`                                                                                                                                                                                |
| `platform_audit_logs`                     | `platform-admin-audit.repository.ts`                                                                                                                                                                  | `timestamp`, `targetId`                                                                                                                                                                                |
| `reports` (aggregations)                  | `platform-admin-reports.repository.ts`, `platform-admin-reports-list.repository.ts`                                                                                                                   | Server-side `$match` / `$group` / `$sum` across `orders`, `payments`, `print_jobs`                                                                                                                     |

_(Test-only in-memory mock DB lives in `apps/api/src/mock-db.ts` and `mock-db-aggregate.ts`.)_

---

## 7. Frontend Architecture (`apps/web/`)

### Routes & Pages (`apps/web/app/**/page.tsx`)

- **Public Marketing & Legal:** `/` (`page.tsx` → `home-landing-content.tsx`), `/why`, `/how-it-works`, `/about`, `/privacy`, `/terms`, `/refunds`.
- **Customer QR Storefront:** `/s/[slug]` (`s/[slug]/page.tsx`, `force-dynamic`, SSR `fetchPublicStudio` → `CustomerStudioView`).
- **Operator Portal:** `/portal` (`portal/page.tsx` → `OperatorPortal`), `/operator` (`operator/page.tsx` role redirector).
- **Platform Admin Portal:** `/admin` (`admin/page.tsx` → `AdminPortalView`).

### State, API Clients & Hooks (`apps/web/src/` & `apps/web/app/hooks/`)

- **API Clients (`apps/web/src/api-client.ts` & `*-client.ts`):** Centralized HTTP/JSON/blob transport (`requestApiResponse`, `requestApiJson`, `requestApiVoid`, `requestApiBlob`, `ApiClientError`, `getApiBaseUrl`) in `api-client.ts` and shared browser Razorpay SDK loader/types in `razorpay-checkout.ts`, consumed by domain-specific client wrappers validating payloads against `@snapprint/contracts` Zod schemas: `auth-client.ts`, `customer-client.ts` (manages `sessionStorage` QR session & active order), `upload-client.ts`, `order-client.ts`, `payment-client.ts`, `studio-client.ts`, `workspace-client.ts`, `printer-client.ts`, `printer-capability-client.ts`, `subscription-client.ts`, `user-profile-client.ts`, `platform-admin-client.ts`, `platform-admin-printer-client.ts`, `platform-plans-client.ts`.
- **Browser request lifecycle:** `apps/web/src/request-store.ts` owns request identity, in-flight sharing, expiry, invalidation, aborts, visibility and polling. `app/hooks/use-server-request.ts` subscribes UI to the current scoped query. Operator resources use the authentication generation, studio, resource and query in the key. Logout clears authenticated resources and suspends reads while the session ends. Imperative reads and manual refresh wait for the current invalidation revision. Views call shared clients through their query owner and subscribe only while their data is needed.
- **Operator live updates:** `use-studio-events.ts` owns the workspace SSE connection and validates events against the shared schema. `operator-requests.ts` maps events and mutations to scoped resource invalidations. The request store coalesces invalidations. Visible Orders, Print Queue, metrics and fleet retain reconciliation polling because the backend event stream is process-local and does not replay missed events. Printer Setup and the portal status share the fleet query. Preview blobs are retained only while subscribed.
- **Storefront sessions and orders:** `customer-client.ts` coordinates session creation and rotation through the request store, then persists the issued QR session. `customer-requests.ts` scopes the canonical order read to the slug, QR session and order. Restoration and confirmation share the validated result from `order-client.ts`. Rotation supersedes pending ensures, clears the old scoped reads and draft, and shares its new session with concurrent callers. Confirmation retains the existing payment-dependent polling cadence and stops polling terminal orders.
- **Admin queries:** `admin-requests.ts` scopes resources to the authenticated Admin session. The tenant directory uses the normalized contract query and server pagination. Metrics, filtered pages, unfiltered selectors, Deleted Users, printer configuration and report pages have distinct identities. Plans, subscription lists and the override modal share the catalog query. Reports subscribe when opened. Successful mutations invalidate only affected resource families.
- **Authorization & Formatting Helpers:** `studio-authorization.ts` (`resolveStudioAuthorization`, `isActivePlatformAdmin`), `app/s/[slug]/format-size-label.ts` (re-exporting `@snapprint/domain` `resolveFormatLabel`), `app/components/studio-selector.tsx` (`formatStudioOptionLabel`), `app/admin/admin-subscription-helpers.ts` (`formatPlanLabel`), `printer-custom-size-sync.ts`.
- **Key Hooks (`apps/web/app/hooks/` & `app/admin/` & `app/s/[slug]/`):**
  - Portal/Operator: `use-operator-session.ts`, `use-operator-queue.ts`, `use-pc-agent-status.ts`, `use-printer-fleet-data.ts`, `use-printer-config-form.ts`, `use-studio-order-acceptance.ts`, `use-order-document-preview.ts`, `use-shared-retention-clock.ts` (single minute-interval server-synced clock), `use-user-profile.ts`, `use-dialog.ts` (body scroll-lock for modals).
  - Customer: `use-storefront-documents.ts`, `use-customer-document-preview.ts`, `use-pdf-page-previews.ts` (backed by lazy `pdfjs-dist` renderer `pdf-page-renderer.ts`), `use-smart-paper-workflow.ts`, `use-smart-paper-adjustment.ts`.
  - Admin: `use-admin-portal-data.ts`, `use-admin-subscriptions.ts`, `use-admin-printer-config.ts`, `use-admin-plan-form.ts`, `use-admin-deleted-users.ts`.

### Component Domains (`apps/web/app/`)

- **Storefront (`s/[slug]/`):** `CustomerStudioView` → `DocumentPrintWorkflow` (`photo-dropzone.tsx`, `photo-uploader.tsx`, `storefront-step-header.tsx`, `storefront-stage-views.tsx`, `storefront-file-summary.tsx`, `storefront-configure-card.tsx`, `document-options-grid.tsx`, `document-rate-selector.tsx`, `document-orientation-select.tsx`, `document-pages-per-sheet-select.tsx`, `document-scaling-select.tsx`, `document-copies-stepper.tsx`, `storefront-preview-panel.tsx`, `document-preview-modal.tsx`, `order-summary-card.tsx`, `customer-payment-card.tsx`, `components/ui/slide-to-pay.tsx`, `order-confirmation-view.tsx`, `smart-paper-adjustment-editor.tsx`, `smart-paper-card-framer.tsx`, `smart-paper-placement-editor.tsx`, `smart-paper-crop-overlay.tsx`).
- **Operator Portal (`components/`):** `OperatorPortal` → `OperatorPortalHeader` + `PortalScopeContainer` + `OperatorStudioHub` (KPI bar + tablist) + `PortalModals` (`OrderFulfillmentView`, `PrinterPageSetupView`, `ProfileSettingsView`, `ShopSetupWizard`, `ShopPaymentModal`, `StudioSubscriptionModal`, `StaffManagementModal`, `StudioQrModal`, `AgentPairingModal`, `CounterPaymentModal`, `OrderHandoverConfirmModal`).
- **Platform Admin (`admin/`):** `AdminPortalView` (KPI grid, `AdminShopTable`, `AdminPrinterPricingView`, `AdminSubscriptionsView`, `AdminPlansView`, `AdminUserTable`, `AdminDeletedUsersView`, `AdminAuditTable`, `AdminStudioReportsPanel`).

---

## 8. Native Windows Print Service (`apps/print-service`)

- **Build:** `build.ps1` / `build.ts` compiles `src/*.cs` via .NET 4.0 `csc.exe` into `dist/SnapPrintService.exe` (versioned from `apps/print-service/package.json`, surfaced in `apps/web/next.config.ts` as `NEXT_PUBLIC_SERVICE_VERSION`).
- **Modes (`Program.cs`):** `--service` runs `SnapPrintWindowsService` (`ServiceBase`); default runs single-instance WinForms `SetupWindow` + system tray UI (`SetupWindow*.cs`, `ModernUiControls.cs`, `AdaptiveLayoutCalculator.cs`).
- **Config & Security (`AgentConfig.cs`):** Persists `%APPDATA%\.snapprint\agent-config.json`; encrypts `deviceToken` per-user via Windows DPAPI (`ProtectedData.Protect`).
- **API & Worker Loop (`FastifyClient.cs`, `PrintEngine.cs`):**
  - Enrolls via `POST /agent/enroll`; polls `GET /agent/jobs/pending` every 3s; sends `POST /agent/heartbeat` and `POST /agent/sync-printers` (`status_only` for owned printers) every 30s.
  - Downloads document (`GET /agent/jobs/:jobId/document`), prints PDFs via WinRT PDF rendering + `PrintDocument` (`WindowsPdfPrinter.cs`), images/RAW via GDI+/Win32 spooler (`Win32Spooler.cs`, `Win32Native.cs`), then reports `processing` / `completed` / `failed` to `POST /agent/jobs/:jobId/status`.
- **Self-Update (`SelfUpdater.cs`):** Checks `/downloads/windows-service/metadata` or GitHub Releases, verifies SHA-256, and executes a PowerShell trampoline to replace `SnapPrintService.exe`.

---

## 9. Configuration, CI/CD & Infrastructure

- **Environment (`apps/api/src/config.ts`):** Validates `PORT`, `HOST`, `NODE_ENV`, `MONGODB_URI`, `MONGODB_DB_NAME`, `SESSION_SECRET`, `COOKIE_SECRET`, `CORS_ALLOWED_ORIGINS`, `TRUST_PROXY`, `COOKIE_SECURE`, `RAZORPAY_*`, `CLOUDINARY_*`, `ZEPTOMAIL_*`, `MSG91_*`. Production enforces non-default secrets, `MONGODB_URI`, and `COOKIE_SECURE=true`.
- **Deployment Targets:**
  - `apps/api`: Node container on Render (`render.yaml`, `pnpm start:api`, health check `/health`).
  - `apps/web`: Next.js on Vercel (`vercel.json`, `apps/web/vercel.json`, `bom1` region).
- **CI/CD (`.github/workflows/`):**
  - `ci.yml`: Runs `pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (with `mongo:7` service container for real DB suites), `pnpm build`, `pnpm check:file-sizes`, `pnpm check:architecture`, `pnpm security:audit`, and secret scan on `main` pushes/PRs.
  - `cd.yml`: Production build readiness check (`pnpm build`; deployment inactive until configured).
  - `package-windows-service.yml`: Windows native service artifact packaging.

---

## 10. Core End-to-End Business Workflows

1. **Operator Onboarding & Shop Activation:**
   - Owner registers/logs in via Email OTP (`POST /auth/register*` or `/auth/login/otp/*`, dispatched via MSG91/ZeptoMail) → receives `HttpOnly` operator session cookie.
   - Creates studio (`POST /studios`, status `onboarding`), configures profile/rates/Razorpay (`POST /studios/:studioId/verify-razorpay`), activates (`POST /studios/:studioId/activate` → `active`), and activates trial/paid subscription (`/studios/:studioId/subscription/*`).
2. **Workstation Pairing & Printer Discovery:**
   - Operator generates `SNAP-XXXX-YYYY` pairing key (`POST /studios/:studioId/agent/pairing-keys`).
   - Windows Print Service / Print Agent calls `POST /agent/enroll` → receives `deviceToken`, discovers OS printers via Win32 `EnumPrinters`, and registers/syncs selected printers (`POST /agent/printers/register`, `POST /agent/sync-printers`).
3. **Customer Zero-Login QR Order & Payment:**
   - Customer scans studio QR → `/s/[slug]` loads `GET /public/studios/:slug` (live checkout availability from active subscription + online agent + eligible printer) and creates 120-min QR session (`POST /public/studios/:slug/sessions`).
   - Uploads photos/PDFs (`POST .../assets/upload` → private storage + `photo_assets`). The optional legacy intent route remains compatible. Upload admission serializes quota reservation for the session, then releases the lease before the storage write. Restored previews revalidate authorization and expiry before returning an ETag match. The Storefront requests a quote (`POST .../quote` via `calculateOrderQuote`). The optional Smart Paper Adjustment editor confirms physical dimensions for small documents, or fits full-page documents to the selected paper, then deterministically arranges and optionally adjusts placements. Backend validation and final-output pricing apply before persistence. A renewable MongoDB lease prevents concurrent Smart Paper composition for the same studio and idempotency key. The order stores an immutable layout snapshot and a private submission fingerprint. The composer generates each output group once and reuses the bytes for each copy. Compatible composed output groups use one private PDF and one-copy order item per whole-layout copy, with stable item IDs and SHA-256 integrity hashes. Smart Crop runs on demand in a browser worker and proposes a normalized rectangle in the manual crop editor. Applying it uses the existing crop contract and composition path.
   - **Online Payment:** `POST .../pay/initiate` → Razorpay Checkout → `POST .../pay/verify` (and/or `POST /webhooks/razorpay`) reconciles against `order.totalAmountMinor`; once `PAID`, calls `autoDispatchOrderPrintJobs`.
   - **Counter Payment:** Operator records cash/UPI (`POST /studios/:studioId/orders/:orderId/payments/counter`); once `PAID`, auto-dispatches print jobs.
4. **Print Job Routing, Execution & Handover:**
   - `createPrintJobsForOrder` (`packages/domain/src/printer-routing.ts`) routes each item to an eligible printer matching paper size, color mode, and duplex support (primary before backup, online before busy), creating `print_jobs` records (`pending`).
   - Workstation daemon claims jobs (`GET /agent/jobs/pending` with 10-min lease + subscription entitlement check), downloads binary (`GET /agent/jobs/:jobId/document`), spools to Windows printer, and posts `completed` (`POST /agent/jobs/:jobId/status`).
   - When all jobs for an order complete, order transitions to `ready`. Operator confirms physical verification (`PATCH .../status` with `confirmedHandover: true`) → `completed`, unlocking document purge (`DELETE .../documents/:assetId`).
