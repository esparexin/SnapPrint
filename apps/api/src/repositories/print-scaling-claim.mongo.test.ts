import { PDFDocument } from 'pdf-lib';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import { updateDeviceHeartbeat } from './agent-device.repository.js';
import { prepareOrderAdmission } from './printer-pricing-admission.repository.js';
import { atomicClaimNextPendingJobs } from './print-job-claim.repository.js';
import { autoDispatchOrderPrintJobs } from './print-job-dispatch.repository.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';

describe('Real MongoDB: Print Scaling Admission & Legacy Agent Claim Filtering', () => {
  let ctx: RealMongoTestContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  async function seedStudio(studioId: string, deviceId: string, agentVersion: string) {
    const now = new Date();
    await ctx!.db.collection('studios').insertOne({
      id: studioId,
      slug: `slug-${studioId}`,
      name: 'Scaling Studio',
      status: 'active',
      settings: { currency: 'INR', paymentPolicy: 'payment_required' },
      createdAt: now,
      updatedAt: now,
    });
    await ctx!.db.collection('agent_devices').insertOne({
      deviceId,
      studioId,
      hostname: 'WIN-SHOP-1',
      osPlatform: 'win32',
      agentVersion,
      deviceToken: `tok_${deviceId}`,
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });
    await ctx!.db.collection('studio_printers').insertOne({
      id: 'prn_scale_1',
      studioId,
      deviceId,
      name: 'Laser A4',
      driverName: 'Brother HL',
      role: 'primary',
      printMode: 'both',
      isColorSupported: true,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      printableMarginsMm: { topMm: 5, rightMm: 6, bottomMm: 5, leftMm: 6 },
      status: 'online',
      isDefaultOsPrinter: true,
      isEnabled: true,
      isOsInstalled: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }

  it('gates legacy 0.2.6 agents from strict physical jobs without blocking fit_to_page jobs', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    const studioId = 'std_scale_claim';
    const deviceId = 'dev_scale_1';
    await seedStudio(studioId, deviceId, '0.2.7');
    const now = new Date();

    await ctx.db.collection('orders').insertMany([
      {
        orderId: 'ord_strict_scale_0001',
        orderNumber: 'ORD-S1',
        studioId,
        sessionId: 'ses_scale_test_0001',
        idempotencyKey: 'idem_scale_strict_1',
        paymentStatus: 'PAID',
        status: 'submitted',
        totalSheets: 1,
        totalAmountMinor: 200,
        currency: 'INR',
        items: [
          {
            itemId: 'item_strict',
            assetId: 'ast_pdf_1',
            filename: 'card.pdf',
            paperSize: 'A4',
            colorMode: 'color',
            sides: 'single_sided',
            orientation: 'landscape',
            scaling: 'actual_size',
            pageSelection: '1',
            copies: 1,
            documentPageCount: 1,
            selectedPagesCount: 1,
            sheetsCount: 1,
            unitPriceMinor: 200,
            subtotalMinor: 200,
            smartPaperLayoutHash: 'a'.repeat(64),
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_legacy_scale_0001',
        orderNumber: 'ORD-L1',
        studioId,
        sessionId: 'ses_scale_test_0001',
        idempotencyKey: 'idem_scale_legacy_1',
        paymentStatus: 'PAID',
        status: 'submitted',
        totalSheets: 1,
        totalAmountMinor: 100,
        currency: 'INR',
        items: [
          {
            itemId: 'item_fit',
            assetId: 'ast_pdf_2',
            filename: 'notes.pdf',
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            orientation: 'auto',
            scaling: 'fit_to_page',
            pageSelection: '1',
            copies: 1,
            documentPageCount: 1,
            selectedPagesCount: 1,
            sheetsCount: 1,
            unitPriceMinor: 100,
            subtotalMinor: 100,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await autoDispatchOrderPrintJobs(ctx.db, studioId, 'ord_strict_scale_0001');
    await autoDispatchOrderPrintJobs(ctx.db, studioId, 'ord_legacy_scale_0001');

    // Downgrade workstation heartbeat to 0.2.6 -> claims ONLY ord_legacy_scale_0001 (fit_to_page + auto)
    await updateDeviceHeartbeat(ctx.db, deviceId, '0.2.6');
    const legacyClaim = await atomicClaimNextPendingJobs(ctx.db, studioId, deviceId, 5, {
      deviceAgentVersion: '0.2.6',
    });
    expect(legacyClaim).toHaveLength(1);
    expect(legacyClaim[0]!.orderId).toBe('ord_legacy_scale_0001');

    // Upgrade to 0.2.7 -> claims queued strict job immediately with full scaling & precomposed flags
    await updateDeviceHeartbeat(ctx.db, deviceId, '0.2.7');
    const modernClaim = await atomicClaimNextPendingJobs(ctx.db, studioId, deviceId, 5, {
      deviceAgentVersion: '0.2.7',
    });
    expect(modernClaim).toHaveLength(1);
    expect(modernClaim[0]!.orderId).toBe('ord_strict_scale_0001');
    expect(modernClaim[0]!.scaling).toBe('actual_size');
    expect(modernClaim[0]!.orientation).toBe('landscape');
    expect(modernClaim[0]!.isPrecomposedOutput).toBe(true);
  });

  it('rejects DPI-less images under Actual Size/Shrink to Fit and rejects oversized Actual Size', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    const studioId = 'std_admit_bounds';
    const sessionId = 'ses_admit_1234567890';
    await seedStudio(studioId, 'dev_mod', '0.2.7');

    const dummyPdf = await PDFDocument.create();
    dummyPdf.addPage([600, 842]);
    const pdfLen = (await dummyPdf.save()).byteLength;

    await ctx.db.collection('photo_assets').insertMany([
      {
        assetId: 'ast_dpi_missing_01',
        studioId,
        sessionId,
        originalFilename: 'photo.webp',
        mimeType: 'image/webp',
        fileSizeBytes: 1024,
        widthPx: 800,
        heightPx: 600,
        hasReliablePhysicalSize: false,
        pageCount: 1,
        storageKey: 'studios/std_admit_bounds/ses_1/photo.webp',
        createdAt: new Date(),
      },
      {
        assetId: 'ast_pdf_oversized1',
        studioId,
        sessionId,
        originalFilename: 'wide.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: pdfLen,
        hasReliablePhysicalSize: true,
        physicalWidthMm: 205, // A4 width 210 - (6 + 6) = 198 mm printable
        physicalHeightMm: 280,
        pageCount: 1,
        storageKey: 'studios/std_admit_bounds/ses_1/wide.pdf',
        createdAt: new Date(),
      },
    ]);

    const noDpiRes = await prepareOrderAdmission(ctx.db, studioId, sessionId, [
      {
        assetId: 'ast_dpi_missing_01',
        paperSize: 'A4',
        colorMode: 'color',
        sides: 'single_sided',
        scaling: 'shrink_to_fit',
        orientation: 'portrait',
      },
    ]);
    expect(noDpiRes.error?.code).toBe('UNRELIABLE_IMAGE_PHYSICAL_SIZE');

    const boundsRes = await prepareOrderAdmission(ctx.db, studioId, sessionId, [
      {
        assetId: 'ast_pdf_oversized1',
        paperSize: 'A4',
        colorMode: 'color',
        sides: 'single_sided',
        scaling: 'actual_size',
        orientation: 'portrait',
      },
    ]);
    expect(boundsRes.error?.code).toBe('PRINTABLE_BOUNDS_EXCEEDED');
  });
});
