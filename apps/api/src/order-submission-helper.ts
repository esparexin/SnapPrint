import { randomUUID } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import { Db } from 'mongodb';
import {
  OrderRecord,
  OrderRecordInput,
  OrderSubmissionRequest,
  SmartPaperLayout,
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
import { persistComposedSmartPaperOrder } from './smart-paper-composition.js';
import { buildSmartPaperQuote, SmartPaperOrderError } from './smart-paper-order.js';
import type { StorageService } from './storage/storage-service.js';
import { emitOrderCreatedEvent } from './studio-events.js';

type AdmittedItems = Parameters<typeof buildSmartPaperQuote>[2];
type OrderBase = Omit<
  OrderRecordInput,
  'items' | 'totalSheets' | 'totalAmountMinor' | 'smartPaperLayout'
>;
type OrderLimitPolicy = {
  capabilities?: Parameters<typeof evaluateOrderPrintLimit>[1];
  contactPhone?: string;
};

export type OrderSubmissionResult =
  | { ok: true; status: 200 | 201; order: OrderRecord }
  | { ok: false; status: number; code: string; message: string };

function enforceOrderPrintLimit(totalSheets: number, policy?: OrderLimitPolicy): void {
  const check = evaluateOrderPrintLimit(totalSheets, policy?.capabilities);
  if (check.allowed === false && check.limit !== undefined) {
    throw new SmartPaperOrderError(
      422,
      'PRINTS_LIMIT_EXCEEDED',
      formatOrderPrintLimitMessage(check.limit, policy?.contactPhone)
    );
  }
}

export async function submitCustomerOrderIdempotent(
  db: Db,
  storage: StorageService | undefined,
  log: FastifyBaseLogger | undefined,
  order: OrderBase,
  items: AdmittedItems,
  rates: PricingMatrix | undefined,
  layout?: SmartPaperLayout,
  limitPolicy?: OrderLimitPolicy
): Promise<{ order: OrderRecord; created: boolean }> {
  if (!layout) {
    const quote = calculateOrderQuote({ items: [...items], rates });
    enforceOrderPrintLimit(quote.totalSheets, limitPolicy);
    return createOrderRecordIdempotent(db, {
      ...order,
      items: quote.items,
      totalSheets: quote.totalSheets,
      totalAmountMinor: quote.totalAmountMinor,
    });
  }

  const quote = await buildSmartPaperQuote(db, order.studioId, items, layout, rates);
  enforceOrderPrintLimit(quote.totalSheets, limitPolicy);
  if (!storage || !log) {
    throw new Error('Storage service is unavailable for Smart Paper order submission.');
  }
  return persistComposedSmartPaperOrder({
    db,
    storage,
    log,
    order,
    quote,
    layout,
    persist: (record) => createOrderRecordIdempotent(db, record),
  });
}

export async function submitCustomerOrder(
  db: Db,
  storage: StorageService | undefined,
  log: FastifyBaseLogger | undefined,
  order: OrderBase,
  items: AdmittedItems,
  rates: PricingMatrix | undefined,
  layout?: SmartPaperLayout,
  limitPolicy?: OrderLimitPolicy
): Promise<OrderRecord> {
  const res = await submitCustomerOrderIdempotent(
    db,
    storage,
    log,
    order,
    items,
    rates,
    layout,
    limitPolicy
  );
  return res.order;
}

function hasConflictingOrderPayload(
  existing: OrderRecord,
  sessionId: string,
  payload: OrderSubmissionRequest
): boolean {
  if (existing.sessionId !== sessionId) return true;
  if (
    (existing.customerName ?? '') !== (payload.customerName?.trim() ?? '') ||
    (existing.customerPhone ?? '') !== (payload.customerPhone?.trim() ?? '') ||
    (existing.notes ?? '') !== (payload.notes?.trim() ?? '')
  ) {
    return true;
  }
  if (payload.smartPaperLayout || existing.smartPaperLayout) {
    return (
      JSON.stringify(existing.smartPaperLayout?.layout ?? null) !==
      JSON.stringify(payload.smartPaperLayout ?? null)
    );
  }
  if (existing.items.length !== payload.items.length) return true;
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
  return { ok: true, status: 200, order: await enrichOrderWithAssetRetention(db, studioId, existing) };
}

export async function createOrderRecordIdempotent(
  db: Db,
  order: OrderRecordInput
): Promise<{ order: OrderRecord; created: boolean }> {
  try {
    return { order: await createOrderRecord(db, order), created: true };
  } catch (err) {
    if ((err as { code?: number } | null)?.code === 11000) {
      const existing = await findOrderByStudioAndIdempotency(db, order.studioId, order.idempotencyKey);
      if (existing) return { order: existing, created: false };
    }
    throw err;
  }
}

export async function executeCustomerOrderSubmission(params: {
  db: Db;
  storage?: StorageService;
  log?: FastifyBaseLogger;
  studio: Studio;
  sessionId: string;
  payload: OrderSubmissionRequest;
}): Promise<OrderSubmissionResult> {
  const { db, storage, log, studio, sessionId, payload } = params;
  const existing = await findOrderByStudioAndIdempotency(db, studio.id, payload.idempotencyKey);
  if (existing) return resolveIdempotentReplay(db, studio.id, sessionId, existing, payload);

  const assetIds = Array.from(new Set(payload.items.map((i) => i.assetId))).sort();
  if (!(await pinPhotoAssetsForOrder(db, studio.id, sessionId, assetIds))) {
    const raced = await findOrderByStudioAndIdempotency(db, studio.id, payload.idempotencyKey);
    if (raced) return resolveIdempotentReplay(db, studio.id, sessionId, raced, payload);
    return { ok: false, status: 404, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' };
  }

  try {
    const admission = await prepareOrderAdmission(db, studio.id, sessionId, payload.items, studio.settings.printRates);
    if (admission.error) {
      return { ok: false, status: admission.error.status, code: admission.error.code, message: admission.error.message };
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
      (admission.rates ?? studio.settings.printRates) as PricingMatrix | undefined,
      payload.smartPaperLayout,
      { capabilities: studio.capabilities, contactPhone: studio.settings?.contactPhone }
    );
    const enriched = await enrichOrderWithAssetRetention(db, studio.id, saved);
    if (!created && hasConflictingOrderPayload(saved, sessionId, payload)) {
      return { ok: false, status: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'Idempotency key has already been used with a different order payload.' };
    }
    if (created) emitOrderCreatedEvent(enriched);
    return { ok: true, status: created ? 201 : 200, order: enriched };
  } catch (err) {
    if (err instanceof SmartPaperOrderError) {
      return { ok: false, status: err.statusCode, code: err.code, message: err.message };
    }
    throw err;
  } finally {
    await unpinPhotoAssetsForOrder(db, studio.id, sessionId, assetIds);
  }
}
