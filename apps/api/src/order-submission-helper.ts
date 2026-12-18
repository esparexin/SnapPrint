import { randomUUID } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import type { Db } from 'mongodb';
import type { OrderRecord, OrderSubmissionRequest, Studio } from '@snapprint/contracts';
import { validateMultiPageSelectionConfirmation } from '@snapprint/domain';
import { findOrderSubmission } from './repositories/order.repository.js';
import {
  pinPhotoAssetsForOrder,
  unpinPhotoAssetsForOrder,
} from './repositories/order-asset-admission.repository.js';
import { enrichOrderWithAssetRetention } from './repositories/order-retention.repository.js';
import {
  getStudioActivePrintersAndCapabilities,
  prepareOrderAdmission,
} from './repositories/printer-allowance.repository.js';
import { submitCustomerOrderIdempotent } from './customer-order-persistence.js';
import {
  SmartPaperOrderError,
  hasConflictingOrderPayload,
} from './smart-paper-order-validation.js';
import {
  claimSmartPaperSubmission,
  fingerprintOrderRequest,
} from './smart-paper-submission-lease.js';
import type { StorageService } from './storage/storage-service.js';
import { measureStorefront } from './storefront-performance.js';
import { emitOrderCreatedEvent } from './studio-events.js';

export { createOrderRecordIdempotent, submitCustomerOrder } from './customer-order-persistence.js';

export type OrderSubmissionResult =
  | { ok: true; status: 200 | 201; order: OrderRecord }
  | { ok: false; status: number; code: string; message: string };

type ExistingSubmission = NonNullable<Awaited<ReturnType<typeof findOrderSubmission>>>;

async function resolveIdempotentReplay(
  db: Db,
  studioId: string,
  sessionId: string,
  existing: ExistingSubmission,
  payload: OrderSubmissionRequest
): Promise<OrderSubmissionResult> {
  if (
    existing.fingerprint
      ? existing.fingerprint !== fingerprintOrderRequest(sessionId, payload)
      : hasConflictingOrderPayload(existing.order, sessionId, payload)
  ) {
    return {
      ok: false,
      status: 409,
      code: 'IDEMPOTENCY_CONFLICT',
      message: 'Idempotency key has already been used with a different order payload.',
    };
  }
  return {
    ok: true,
    status: 200,
    order: await enrichOrderWithAssetRetention(db, studioId, existing.order),
  };
}

export async function executeCustomerOrderSubmission(params: {
  db: Db;
  storage?: StorageService;
  log?: FastifyBaseLogger;
  studio: Studio;
  fleet?: Awaited<ReturnType<typeof getStudioActivePrintersAndCapabilities>>;
  sessionId: string;
  payload: OrderSubmissionRequest;
  omittedPageSelectionAssetIds?: ReadonlySet<string>;
}): Promise<OrderSubmissionResult> {
  const { db, storage, log, studio, sessionId, payload, omittedPageSelectionAssetIds, fleet } =
    params;
  const findExisting = () =>
    measureStorefront('mongo.idempotency_lookup', () =>
      findOrderSubmission(db, studio.id, payload.idempotencyKey)
    );
  const existing = await findExisting();
  if (existing) return resolveIdempotentReplay(db, studio.id, sessionId, existing, payload);
  const needsCompositionLease =
    Boolean(payload.smartPaperLayout) ||
    payload.items.some((item) => (item.pagesPerSheet ?? 1) > 1);
  const lease = needsCompositionLease
    ? await claimSmartPaperSubmission({
        db,
        studioId: studio.id,
        sessionId,
        key: payload.idempotencyKey,
        log,
      })
    : undefined;
  if (lease === null) {
    const replay = await findExisting();
    if (replay) return resolveIdempotentReplay(db, studio.id, sessionId, replay, payload);
    return {
      ok: false,
      status: 409,
      code: 'ORDER_SUBMISSION_IN_PROGRESS',
      message: 'Your order is still being prepared. Please try again shortly.',
    };
  }
  const assetIds = Array.from(new Set(payload.items.map((i) => i.assetId))).sort();
  let pinned = false;
  try {
    // A completed request can release its lease between our first lookup and claim.
    const replay = lease && (await findExisting());
    if (replay) return resolveIdempotentReplay(db, studio.id, sessionId, replay, payload);
    pinned = await measureStorefront('mongo.asset_pin', () =>
      pinPhotoAssetsForOrder(db, studio.id, sessionId, assetIds)
    );
    if (!pinned) {
      const raced = await findExisting();
      if (raced) return resolveIdempotentReplay(db, studio.id, sessionId, raced, payload);
      return { ok: false, status: 404, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' };
    }
    lease?.pin(assetIds);
    const admission = await measureStorefront('mongo_and_pricing.admission', () =>
      prepareOrderAdmission(
        db,
        studio.id,
        sessionId,
        payload.items,
        studio.settings.printRates,
        undefined,
        fleet
      )
    );
    if (admission.error) {
      return {
        ok: false,
        status: admission.error.status,
        code: admission.error.code,
        message: admission.error.message,
      };
    }
    const omittedErr = validateMultiPageSelectionConfirmation(
      admission.items!,
      omittedPageSelectionAssetIds
    );
    if (omittedErr) {
      return { ok: false, status: 400, code: 'VALIDATION_ERROR', message: omittedErr };
    }
    const nowIso = new Date().toISOString();
    const { order: saved, created } = await submitCustomerOrderIdempotent(
      db,
      storage,
      log,
      {
        orderId: 'ord_' + randomUUID(),
        orderNumber: 'ORD-' + randomUUID().substring(0, 6).toUpperCase(),
        studioId: studio.id,
        sessionId,
        idempotencyKey: payload.idempotencyKey,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        notes: payload.notes,
        currency: 'INR',
        status: 'submitted',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      admission.items!,
      admission.rates ?? studio.settings.printRates,
      payload.smartPaperLayout,
      { capabilities: studio.capabilities, contactPhone: studio.settings?.contactPhone },
      lease ? { ...lease, fingerprint: fingerprintOrderRequest(sessionId, payload) } : undefined
    );
    if (!created) {
      const replay = await findExisting();
      if (replay) return resolveIdempotentReplay(db, studio.id, sessionId, replay, payload);
    }
    const enriched = await measureStorefront('mongo.order_retention', () =>
      enrichOrderWithAssetRetention(db, studio.id, saved)
    );
    if (created) emitOrderCreatedEvent(enriched);
    return { ok: true, status: created ? 201 : 200, order: enriched };
  } catch (err) {
    if (err instanceof SmartPaperOrderError) {
      return { ok: false, status: err.statusCode, code: err.code, message: err.message };
    }
    throw err;
  } finally {
    try {
      if (pinned && (!lease || (await lease.canUnpin())))
        await measureStorefront('mongo.asset_unpin', () =>
          unpinPhotoAssetsForOrder(db, studio.id, sessionId, assetIds)
        );
    } finally {
      await lease?.release();
    }
  }
}
