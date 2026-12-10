import { randomUUID } from 'node:crypto';
import { Db } from 'mongodb';
import {
  OrderRecord,
  OrderRecordInput,
  OrderSubmissionRequest,
  Studio,
} from '@snapprint/contracts';
import {
  calculateOrderQuote,
  evaluateOrderPrintLimit,
  formatOrderPrintLimitMessage,
  PricingMatrix,
} from '@snapprint/domain';
import {
  createOrderRecord,
  findOrderByStudioAndIdempotency,
} from './repositories/order.repository.js';
import {
  pinPhotoAssetsForOrder,
  unpinPhotoAssetsForOrder,
} from './repositories/order-asset-admission.repository.js';
import { enrichOrderWithAssetRetention } from './repositories/order-retention.repository.js';
import { prepareOrderAdmission } from './repositories/printer-allowance.repository.js';
import { emitOrderCreatedEvent } from './studio-events.js';

export type OrderSubmissionResult =
  | { ok: true; status: 200 | 201; order: OrderRecord }
  | { ok: false; status: number; code: string; message: string };

function hasConflictingOrderPayload(
  existing: OrderRecord,
  sessionId: string,
  payload: OrderSubmissionRequest
): boolean {
  if (existing.sessionId !== sessionId || existing.items.length !== payload.items.length) {
    return true;
  }
  if (
    (existing.customerName ?? '') !== (payload.customerName?.trim() ?? '') ||
    (existing.customerPhone ?? '') !== (payload.customerPhone?.trim() ?? '') ||
    (existing.notes ?? '') !== (payload.notes?.trim() ?? '')
  ) {
    return true;
  }
  return existing.items.some((item, i) => {
    const req = payload.items[i]!;
    return (
      item.assetId !== req.assetId ||
      item.paperSize !== req.paperSize ||
      item.colorMode !== req.colorMode ||
      item.sides !== req.sides ||
      item.orientation !== req.orientation ||
      item.scaling !== req.scaling ||
      item.pageSelection !== req.pageSelection ||
      item.copies !== req.copies
    );
  });
}

async function resolveIdempotentReplay(
  db: Db,
  studioId: string,
  sessionId: string,
  existing: OrderRecord,
  payload: OrderSubmissionRequest
): Promise<OrderSubmissionResult> {
  if (hasConflictingOrderPayload(existing, sessionId, payload)) {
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
    order: await enrichOrderWithAssetRetention(db, studioId, existing),
  };
}

export async function createOrderRecordIdempotent(
  db: Db,
  order: OrderRecordInput
): Promise<{ order: OrderRecord; created: boolean }> {
  try {
    return { order: await createOrderRecord(db, order), created: true };
  } catch (err) {
    if ((err as { code?: number } | null)?.code === 11000) {
      const existing = await findOrderByStudioAndIdempotency(
        db,
        order.studioId,
        order.idempotencyKey
      );
      if (existing) return { order: existing, created: false };
    }
    throw err;
  }
}

export async function executeCustomerOrderSubmission(params: {
  db: Db;
  studio: Studio;
  sessionId: string;
  payload: OrderSubmissionRequest;
}): Promise<OrderSubmissionResult> {
  const { db, studio, sessionId, payload } = params;
  const existing = await findOrderByStudioAndIdempotency(db, studio.id, payload.idempotencyKey);
  if (existing) return resolveIdempotentReplay(db, studio.id, sessionId, existing, payload);

  const assetIds = Array.from(new Set(payload.items.map((i) => i.assetId))).sort();
  const pinned = await pinPhotoAssetsForOrder(db, studio.id, sessionId, assetIds);
  if (!pinned) {
    const raced = await findOrderByStudioAndIdempotency(db, studio.id, payload.idempotencyKey);
    if (raced) return resolveIdempotentReplay(db, studio.id, sessionId, raced, payload);
    return { ok: false, status: 404, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' };
  }

  try {
    const admission = await prepareOrderAdmission(
      db,
      studio.id,
      sessionId,
      payload.items,
      studio.settings.printRates
    );
    if (admission.error) {
      return {
        ok: false,
        status: admission.error.status,
        code: admission.error.code,
        message: admission.error.message,
      };
    }

    const quote = calculateOrderQuote({
      items: admission.items!,
      rates: (admission.rates ?? studio.settings.printRates) as PricingMatrix | undefined,
    });
    const limitCheck = evaluateOrderPrintLimit(quote.totalSheets, studio.capabilities);
    if (limitCheck.allowed === false && limitCheck.limit !== undefined) {
      const msg = formatOrderPrintLimitMessage(limitCheck.limit, studio.settings?.contactPhone);
      return { ok: false, status: 422, code: 'PRINTS_LIMIT_EXCEEDED', message: msg };
    }

    const nowIso = new Date().toISOString();
    const { order: saved, created } = await createOrderRecordIdempotent(db, {
      orderId: 'ord_' + randomUUID(),
      orderNumber: 'ORD-' + randomUUID().substring(0, 6).toUpperCase(),
      studioId: studio.id,
      sessionId,
      idempotencyKey: payload.idempotencyKey,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      notes: payload.notes,
      items: quote.items,
      totalSheets: quote.totalSheets,
      totalAmountMinor: quote.totalAmountMinor,
      currency: 'INR',
      status: 'submitted',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const enriched = await enrichOrderWithAssetRetention(db, studio.id, saved);
    if (!created && hasConflictingOrderPayload(saved, sessionId, payload)) {
      return {
        ok: false,
        status: 409,
        code: 'IDEMPOTENCY_CONFLICT',
        message: 'Idempotency key has already been used with a different order payload.',
      };
    }
    if (created) emitOrderCreatedEvent(enriched);
    return { ok: true, status: created ? 201 : 200, order: enriched };
  } finally {
    await unpinPhotoAssetsForOrder(db, studio.id, sessionId, assetIds);
  }
}
