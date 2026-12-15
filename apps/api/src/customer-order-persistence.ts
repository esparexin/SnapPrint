import type { FastifyBaseLogger } from 'fastify';
import { Db } from 'mongodb';
import { OrderRecord, OrderRecordInput, SmartPaperLayout } from '@snapprint/contracts';
import {
  calculateOrderQuote,
  evaluateOrderPrintLimit,
  FlexiblePricingMatrix,
  formatOrderPrintLimitMessage,
} from '@snapprint/domain';
import {
  createOrderRecord,
  findOrderByStudioAndIdempotency,
} from './repositories/order.repository.js';
import { persistComposedSmartPaperOrder } from './smart-paper-composition.js';
import { buildSmartPaperQuote, SmartPaperOrderError } from './smart-paper-order.js';
import type { StorageService } from './storage/storage-service.js';
import { measureStorefront } from './storefront-performance.js';

type AdmittedItems = Parameters<typeof buildSmartPaperQuote>[2];
type OrderBase = Omit<
  OrderRecordInput,
  'items' | 'totalSheets' | 'totalAmountMinor' | 'pricingBreakdown' | 'smartPaperLayout'
>;
type OrderLimitPolicy = {
  capabilities?: Parameters<typeof evaluateOrderPrintLimit>[1];
  contactPhone?: string;
};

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
  rates: FlexiblePricingMatrix | undefined,
  layout?: SmartPaperLayout,
  limitPolicy?: OrderLimitPolicy,
  guard?: { fingerprint: string; assertActive: () => Promise<void>; fence: () => Promise<void> }
): Promise<{ order: OrderRecord; created: boolean }> {
  if (!layout) {
    const quote = await measureStorefront('pricing.document', () =>
      calculateOrderQuote({ items: [...items], rates })
    );
    enforceOrderPrintLimit(quote.totalSheets, limitPolicy);
    return createOrderRecordIdempotent(db, {
      ...order,
      items: quote.items,
      totalSheets: quote.totalSheets,
      totalAmountMinor: quote.totalAmountMinor,
      ...(quote.pricingBreakdown ? { pricingBreakdown: quote.pricingBreakdown } : {}),
    });
  }

  const quote = await measureStorefront('pricing.smart_paper', () =>
    buildSmartPaperQuote(db, order.studioId, items, layout, rates)
  );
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
    assertLease: guard?.assertActive,
    admittedAssets: items.flatMap((item) => (item.asset ? [item.asset] : [])),
    persist: async (record) => {
      await guard?.fence();
      return createOrderRecordIdempotent(db, record, guard?.fingerprint);
    },
  });
}

export async function submitCustomerOrder(
  db: Db,
  storage: StorageService | undefined,
  log: FastifyBaseLogger | undefined,
  order: OrderBase,
  items: AdmittedItems,
  rates: FlexiblePricingMatrix | undefined,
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

export async function createOrderRecordIdempotent(
  db: Db,
  order: OrderRecordInput,
  fingerprint?: string
): Promise<{ order: OrderRecord; created: boolean }> {
  try {
    return {
      order: await measureStorefront('mongo.order_insert', () =>
        createOrderRecord(db, order, fingerprint)
      ),
      created: true,
    };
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
