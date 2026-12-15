import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

const TEST_SECRET = 'test-session-secret-at-least-32-chars-long!';
const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

describe('E2E Regression: Mixed Smart Paper and Regular Document Orders', () => {
  it('aggregates Smart Paper and regular PDF in the same rate tier into one first print charge', async () => {
    const ctx = await createTestApp();
    await seedTestStudio(ctx, 'std_e2e_sp_mix');
    const now = new Date();
    const sessionId = 'sess_std_e2e_sp_mix';
    const expiresAt = new Date(Date.now() + 7200_000).toISOString();

    await ctx.db.collection('subscriptions').insertOne({
      studioId: 'std_e2e_sp_mix',
      plan: 'quarterly',
      status: 'active',
      startsAt: now,
      expiresAt: new Date(Date.now() + 86400_000 * 30),
      updatedAt: now,
    });
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_sp_mix',
      studioId: 'std_e2e_sp_mix',
      hostname: 'Shop-PC',
      osPlatform: 'win32',
      agentVersion: '0.3.0',
      deviceToken: 'dvt_sp_mix',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_sp_mix',
      studioId: 'std_e2e_sp_mix',
      deviceId: 'dev_sp_mix',
      name: 'Shop Printer',
      driverName: 'HP',
      role: 'primary',
      isColorSupported: false,
      printMode: 'bw_only',
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      capabilityProvenance: 'driver_query',
      status: 'online',
      isDefaultOsPrinter: true,
      isEnabled: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('studios').updateOne(
      { id: 'std_e2e_sp_mix' },
      {
        $set: {
          settings: {
            currency: 'INR',
            autoApproveOrders: false,
            printRates: {
              A4: {
                black_and_white: {
                  singleSidedMinor: 200,
                  doubleSidedMinor: 400,
                  firstPrintSingleSidedMinor: 500,
                },
              },
            },
          },
        },
      }
    );
    ctx.qrSessions.push({
      sessionId,
      studioId: 'std_e2e_sp_mix',
      status: 'active',
      createdAt: now,
      expiresAt: new Date(expiresAt),
    });
    const token = signSessionToken(
      { sessionId, studioId: 'std_e2e_sp_mix', expiresAt },
      TEST_SECRET
    );

    const imgId = 'asset_e2e_sp_img_12345';
    const pdfId = 'asset_e2e_sp_pdf_12345';
    const imgKey = `studios/std_e2e_sp_mix/sessions/${sessionId}/${imgId}/photo.png`;
    await ctx.storage.put(imgKey, ONE_PX_PNG, 'image/png');
    await ctx.db.collection('photo_assets').insertMany([
      {
        assetId: imgId,
        studioId: 'std_e2e_sp_mix',
        sessionId,
        originalFilename: 'photo.png',
        mimeType: 'image/png',
        fileSizeBytes: ONE_PX_PNG.byteLength,
        widthPx: 600,
        heightPx: 400,
        pageCount: 1,
        storageKey: imgKey,
        createdAt: now,
      },
      {
        assetId: pdfId,
        studioId: 'std_e2e_sp_mix',
        sessionId,
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        pageCount: 2,
        storageKey: `studios/std_e2e_sp_mix/sessions/${sessionId}/${pdfId}/notes.pdf`,
        createdAt: now,
      },
    ]);

    const res = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/std-e2e-sp-mix-slug/sessions/${sessionId}/quote`,
      headers: { authorization: `Bearer ${token}` },
      payload: {
        items: [
          {
            assetId: imgId,
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            copies: 1,
            pageSelection: 'all',
          },
          {
            assetId: pdfId,
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            copies: 1,
            pageSelection: 'all',
          },
        ],
        smartPaperLayout: {
          version: 1,
          paperSize: 'A4',
          paperWidthMm: 210,
          paperHeightMm: 297,
          colorMode: 'black_and_white',
          sides: 'single_sided',
          copies: 1,
          sources: [{ assetId: imgId, pageSelection: 'all', copies: 1 }],
          placements: [
            {
              assetId: imgId,
              pageNumber: 1,
              sourceCopyNumber: 1,
              sheetNumber: 1,
              side: 'front',
              xMm: 10,
              yMm: 10,
              widthMm: 80,
              heightMm: 60,
              rotationDegrees: 0,
              dimensionsConfirmed: true,
            },
          ],
        },
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().totalSheets).toBe(3);
    expect(res.json().totalAmountMinor).toBe(900);
    expect(res.json().pricingBreakdown).toHaveLength(1);
    await ctx.app.close();
  });
});
