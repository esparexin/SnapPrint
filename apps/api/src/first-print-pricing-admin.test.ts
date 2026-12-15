import { describe, expect, it } from 'vitest';
import { seedPlatformEnvironment } from './platform-admin-test-helper.js';

describe('API: Admin Saves Preserve Operator First Print Prices', () => {
  it('preserves Operator first print prices on Admin saves and rejects conflicting regular prices', async () => {
    const { app, db, login } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');
    const cookies = { [adminCookie.name]: adminCookie.value };
    await db.collection('studio_printers').updateOne(
      { studioId: 'studio_one', id: 'printer_01' },
      {
        $set: {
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
      }
    );

    const safeAdminPatch = await app.inject({
      method: 'PATCH',
      url: '/admin/studios/studio_one/printers/printer_01',
      cookies,
      payload: {
        printRates: { A4: { black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 } } },
      },
    });
    expect(safeAdminPatch.statusCode).toBe(200);
    expect(safeAdminPatch.json().printer.printRates.A4.black_and_white).toEqual({
      singleSidedMinor: 250,
      doubleSidedMinor: 500,
      firstPrintSingleSidedMinor: 500,
    });

    const conflictAdminPatch = await app.inject({
      method: 'PATCH',
      url: '/admin/studios/studio_one/printers/printer_01',
      cookies,
      payload: {
        printRates: { A4: { black_and_white: { singleSidedMinor: 600, doubleSidedMinor: 400 } } },
      },
    });
    expect(conflictAdminPatch.statusCode).toBe(400);
    await app.close();
  });
});
