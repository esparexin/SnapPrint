import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from './db.js';
import { findStudioById, updateStudioSettings } from './repositories/studio.repository.js';
import {
  findStudioPrinterById,
  updateStudioPrinterConfiguration,
} from './repositories/printer.repository.js';
import { updateAdminStudioPrinter } from './repositories/printer-config.repository.js';
import { findOrderById } from './repositories/order.repository.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from './test-mongo-helper.js';

describe('Real MongoDB: First Print Pricing Persistence, Clearing & Null-Safety', () => {
  let context: RealMongoTestContext | null = null;

  afterEach(async () => {
    if (context) {
      await context.cleanup();
      context = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('persists, preserves across omitted/Admin updates, and explicitly removes cleared optional prices in MongoDB', async () => {
    context = await createRealMongoTestContext();
    await ensureIndexes(context.db);
    const now = new Date();
    const studioId = 'std_fp_mongo_1';

    await context.db.collection('studios').insertOne({
      id: studioId,
      slug: 'std-fp-mongo-1',
      name: 'FP Mongo Studio',
      status: 'active',
      settings: {
        currency: 'INR',
        autoApproveOrders: false,
        printRates: {
          A4: {
            black_and_white: {
              singleSidedMinor: 0,
              doubleSidedMinor: 300,
              firstPrintSingleSidedMinor: null,
            },
          },
        },
      },
      createdAt: now,
      updatedAt: now,
    });

    // Legacy null is normalized to undefined and 0 regular rate is preserved
    const loadedStudio = await findStudioById(context.db, studioId);
    expect(loadedStudio?.settings.printRates?.A4?.black_and_white).toEqual({
      singleSidedMinor: 0,
      doubleSidedMinor: 300,
    });

    // Configure 0 first print + valid non-zero double-sided first print
    await updateStudioSettings(context.db, studioId, {
      printRates: {
        A4: {
          black_and_white: {
            singleSidedMinor: 0,
            doubleSidedMinor: 300,
            firstPrintSingleSidedMinor: 0,
            firstPrintDoubleSidedMinor: 600,
          },
        },
      },
    });
    const rawAfterSet = await context.db.collection('studios').findOne({ id: studioId });
    expect(rawAfterSet?.settings.printRates.A4.black_and_white).toEqual({
      singleSidedMinor: 0,
      doubleSidedMinor: 300,
      firstPrintSingleSidedMinor: 0,
      firstPrintDoubleSidedMinor: 600,
    });

    // Omitting printRates leaves configured first print rates intact
    await updateStudioSettings(context.db, studioId, { autoApproveOrders: true });
    const afterOtherPatch = await findStudioById(context.db, studioId);
    expect(
      afterOtherPatch?.settings.printRates?.A4?.black_and_white?.firstPrintDoubleSidedMinor
    ).toBe(600);

    // Explicit clear removes the field completely from BSON (not null)
    await updateStudioSettings(context.db, studioId, {
      clearFirstPrintPrices: [
        { paperSize: 'A4', colorMode: 'black_and_white', side: 'double_sided' },
      ],
    });
    const rawAfterClear = await context.db.collection('studios').findOne({ id: studioId });
    expect(Object.keys(rawAfterClear?.settings.printRates.A4.black_and_white ?? {})).not.toContain(
      'firstPrintDoubleSidedMinor'
    );
    expect(rawAfterClear?.settings.printRates.A4.black_and_white.firstPrintSingleSidedMinor).toBe(
      0
    );

    // Printer config + Admin save preservation
    await context.db.collection('studio_printers').insertOne({
      id: 'prn_fp_mongo',
      studioId,
      name: 'Canon',
      driverName: 'Canon',
      role: 'primary',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      capabilityProvenance: 'driver_query',
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await updateStudioPrinterConfiguration(context.db, studioId, 'prn_fp_mongo', {
      printRates: {
        A4: {
          black_and_white: {
            singleSidedMinor: 200,
            doubleSidedMinor: 400,
            firstPrintSingleSidedMinor: 500,
          },
        },
      },
    });
    await updateAdminStudioPrinter(context.db, studioId, 'prn_fp_mongo', {
      printRates: {
        A4: {
          black_and_white: {
            singleSidedMinor: 250,
            doubleSidedMinor: 400,
          },
        },
      },
    });
    const printerAfterAdmin = await findStudioPrinterById(context.db, studioId, 'prn_fp_mongo');
    expect(printerAfterAdmin?.printRates?.A4?.black_and_white?.firstPrintSingleSidedMinor).toBe(
      500
    );

    // Historical order with 0 subtotal and null pricingBreakdown normalizes cleanly
    await context.db.collection('orders').insertOne({
      orderId: 'ord_legacy_zero_123456',
      orderNumber: 'ORD-0001',
      studioId,
      sessionId: 'sess_legacy_zero_1234',
      idempotencyKey: 'idem_legacy_zero_1',
      items: [
        {
          assetId: 'ast_legacy_zero_1',
          filename: 'free.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
          documentPageCount: 2,
          selectedPagesCount: 2,
          sheetsCount: 2,
          unitPriceMinor: 100,
          subtotalMinor: 0,
        },
      ],
      totalSheets: 2,
      totalAmountMinor: 0,
      currency: 'INR',
      status: 'completed',
      pricingBreakdown: null,
      createdAt: now,
      updatedAt: now,
    });
    const orderLoaded = await findOrderById(context.db, studioId, 'ord_legacy_zero_123456');
    expect(orderLoaded?.items[0]?.subtotalMinor).toBe(0);
    expect(orderLoaded?.pricingBreakdown).toBeUndefined();
  });
});
