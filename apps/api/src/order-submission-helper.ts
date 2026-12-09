import { randomBytes } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import { OrderRecordInput, OrderRecord, SmartPaperLayout } from '@snapprint/contracts';
import {
  calculateOrderQuote,
  evaluateOrderPrintLimit,
  formatOrderPrintLimitMessage,
  PricingMatrix,
} from '@snapprint/domain';
import { Db } from 'mongodb';
import type { StorageService } from './storage/storage-service.js';
import { buildSmartPaperQuote, SmartPaperOrderError } from './smart-paper-order.js';
import {
  composeAndStoreSmartPaperAssets,
  removeComposedSmartPaperAsset,
} from './smart-paper-composition.js';
import { createOrderRecord } from './repositories/order.repository.js';

type AdmittedItems = Parameters<typeof buildSmartPaperQuote>[2];
type OrderBase = Omit<
  OrderRecordInput,
  'items' | 'totalSheets' | 'totalAmountMinor' | 'smartPaperLayout'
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

export async function submitCustomerOrder(
  db: Db,
  storage: StorageService | undefined,
  log: FastifyBaseLogger,
  order: OrderBase,
  items: AdmittedItems,
  rates: PricingMatrix | undefined,
  layout?: SmartPaperLayout,
  limitPolicy?: OrderLimitPolicy
): Promise<OrderRecord> {
  if (!layout) {
    const quote = calculateOrderQuote({ items: [...items], rates });
    enforceOrderPrintLimit(quote.totalSheets, limitPolicy);
    return createOrderRecord(db, {
      ...order,
      items: quote.items,
      totalSheets: quote.totalSheets,
      totalAmountMinor: quote.totalAmountMinor,
    });
  }

  const quote = await buildSmartPaperQuote(db, order.studioId, items, layout, rates);
  enforceOrderPrintLimit(quote.totalSheets, limitPolicy);
  if (!storage) {
    throw new Error('Storage service is unavailable for Smart Paper order submission.');
  }
  const outputs = await composeAndStoreSmartPaperAssets(
    db,
    storage,
    order.studioId,
    order.sessionId,
    layout,
    log
  );
  try {
    return await createOrderRecord(db, {
      ...order,
      items: quote.items.map((item, index) => {
        const output = outputs[index];
        if (!output) throw new Error('Smart Paper output count does not match the quote.');
        return {
          ...item,
          assetId: output.asset.assetId,
          filename: output.asset.originalFilename,
          outputHashSha256: output.contentHashSha256,
        };
      }),
      totalSheets: quote.totalSheets,
      totalAmountMinor: quote.totalAmountMinor,
      smartPaperLayout: quote.smartPaperLayout,
      events: [
        ...(order.events ?? []),
        {
          eventId: `evt_sp_${Date.now()}_${randomBytes(4).toString('hex')}`,
          fromStatus: order.status,
          toStatus: order.status,
          timestamp: order.createdAt,
          action: 'smart_paper_layout_confirmed',
          reason: `Confirmed Smart Paper layout ${quote.smartPaperLayout!.layoutHash.slice(0, 12)}`,
        },
      ],
    });
  } catch (error) {
    for (const output of outputs) {
      await removeComposedSmartPaperAsset(db, storage, output.asset, log);
    }
    throw error;
  }
}
