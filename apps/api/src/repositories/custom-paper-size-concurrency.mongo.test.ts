import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import {
  createCustomPaperSize,
  CUSTOM_PAPER_SIZES_COLLECTION,
  updateCustomPaperSize,
} from './custom-paper-size.repository.js';
import { PRINTERS_COLLECTION } from './printer.repository.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';

describe('Real MongoDB: Concurrent Custom Paper-Size Creation & Atomic Linking', () => {
  let ctx: RealMongoTestContext | null = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });

  afterAll(async () => {
    await stopSharedTestMongoServer();
  });

  it('deduplicates concurrent identical requests, links distinct concurrent sizes atomically, and heals interrupted links', async () => {
    ctx = await createRealMongoTestContext();
    const { db } = ctx;
    await ensureIndexes(db);

    const now = new Date();
    const studioId = 'std_cps_conc';
    const printerId = 'prn_cps_conc';
    await db.collection(PRINTERS_COLLECTION).insertOne({
      id: printerId,
      studioId,
      name: 'HP LaserJet',
      driverName: 'HP',
      role: 'primary',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    // 1. Concurrent identical requests (varying whitespace/case) yield single DB doc and identical ID
    const identicalResults = await Promise.all([
      createCustomPaperSize(db, studioId, {
        printerId,
        name: '12x18 Poster',
        width: 12,
        height: 18,
        unit: 'in',
      }),
      createCustomPaperSize(db, studioId, {
        printerId,
        name: ' 12x18 poster ',
        width: 12,
        height: 18,
        unit: 'in',
      }),
      createCustomPaperSize(db, studioId, {
        printerId,
        name: '12X18 POSTER',
        width: 12,
        height: 18,
        unit: 'in',
      }),
    ]);

    expect(new Set(identicalResults.map((r) => r.id)).size).toBe(1);
    const posterId = identicalResults[0]!.id;
    expect(
      await db.collection(CUSTOM_PAPER_SIZES_COLLECTION).countDocuments({ studioId, printerId })
    ).toBe(1);

    // 2. Concurrent different sizes both appear in supportedPaperSizes via atomic $addToSet
    const [cardSize, bannerSize] = await Promise.all([
      createCustomPaperSize(db, studioId, {
        printerId,
        name: 'Visiting Card',
        width: 90,
        height: 54,
        unit: 'mm',
      }),
      createCustomPaperSize(db, studioId, {
        printerId,
        name: 'Banner Strip',
        width: 13,
        height: 19,
        unit: 'in',
      }),
    ]);

    const printerDoc = await db
      .collection<{ supportedPaperSizes: string[] }>(PRINTERS_COLLECTION)
      .findOne({ studioId, id: printerId });
    expect(printerDoc?.supportedPaperSizes).toEqual(
      expect.arrayContaining(['A4', posterId, cardSize.id, bannerSize.id])
    );
    expect(printerDoc?.supportedPaperSizes).toHaveLength(4);

    // 3. Simulated interrupted printer link heals cleanly on retry without duplicating size row
    await db
      .collection<{ supportedPaperSizes: string[] }>(PRINTERS_COLLECTION)
      .updateOne({ studioId, id: printerId }, { $pull: { supportedPaperSizes: posterId } });
    const retried = await createCustomPaperSize(db, studioId, {
      printerId,
      name: '12x18 Poster',
      width: 12,
      height: 18,
      unit: 'in',
    });
    expect(retried.id).toBe(posterId);
    const healedPrinter = await db
      .collection<{ supportedPaperSizes: string[] }>(PRINTERS_COLLECTION)
      .findOne({ studioId, id: printerId });
    expect(healedPrinter?.supportedPaperSizes).toContain(posterId);

    // 4. Updating a size to match another existing size rejects duplicate collision cleanly
    await expect(
      updateCustomPaperSize(db, studioId, cardSize.id, {
        name: '12x18 Poster',
        width: 12,
        height: 18,
        unit: 'in',
      })
    ).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_PAPER_SIZE' });
  });
});
