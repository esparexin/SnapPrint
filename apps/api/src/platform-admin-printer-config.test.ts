import { describe, expect, it } from 'vitest';
import { seedPlatformEnvironment } from './platform-admin-test-helper.js';

describe('Platform Admin Printer Config, Isolation & Storefront Sync', () => {
  it('enforces platform_admin authorization on all /admin printer and paper-size endpoints', async () => {
    const { app, login } = await seedPlatformEnvironment();
    const ownerCookie = await login('owner@example.com');

    const unauth = await app.inject({ method: 'GET', url: '/admin/studios/studio_one/printers' });
    expect(unauth.statusCode).toBe(401);

    const forbidden = await app.inject({
      method: 'GET',
      url: '/admin/studios/studio_one/printers',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(forbidden.statusCode).toBe(403);
    expect(JSON.parse(forbidden.payload).code).toBe('PLATFORM_ADMIN_REQUIRED');
    await app.close();
  });

  it('configures printers independently, validates capabilities, and syncs custom sizes', async () => {
    const { app, db, login } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');
    const cookies = { [adminCookie.name]: adminCookie.value };

    // 1. Seed second printer (color + duplex) in studio_one (discovered via agent)
    const createdColorId = 'printer_color_02';
    const now = new Date();
    await db.collection('studio_printers').insertOne({
      id: createdColorId,
      studioId: 'studio_one',
      name: 'Epson Color Pro',
      driverName: 'Epson Color Pro',
      role: 'active_color',
      isColorSupported: true,
      duplexSupport: 'supported',
      supportedPaperSizes: ['A4', 'A3'],
      supportedDuplexSizes: ['A4', 'A3'],
      capabilityProvenance: 'driver_query',
      status: 'online',
      isDefaultOsPrinter: false,
      isEnabled: true,
      assignmentType: 'agent_discovered',
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    // 2. Reject color pricing on monochrome printer_01
    const monoReject = await app.inject({
      method: 'PATCH',
      url: '/admin/studios/studio_one/printers/printer_01',
      cookies,
      payload: {
        printRates: {
          A4: {
            black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 },
            color: { singleSidedMinor: 1000, doubleSidedMinor: 1800 },
          },
        },
      },
    });
    expect(monoReject.statusCode).toBe(400);
    expect(JSON.parse(monoReject.payload).code).toBe('COLOR_NOT_SUPPORTED');

    // 3. Create custom paper size strictly on Epson Color Pro
    const cpsRes = await app.inject({
      method: 'POST',
      url: `/admin/studios/studio_one/printers/${createdColorId}/paper-sizes`,
      cookies,
      payload: { name: '12x18 Poster', width: 12, height: 18, unit: 'in' },
    });
    expect(cpsRes.statusCode).toBe(201);
    const cps = JSON.parse(cpsRes.payload);
    expect(cps.id).toMatch(/^cps_/);

    // 4. Configure independent rates on Epson Color Pro
    const patchColor = await app.inject({
      method: 'PATCH',
      url: `/admin/studios/studio_one/printers/${createdColorId}`,
      cookies,
      payload: {
        supportedPaperSizes: ['A4', 'A3', cps.id],
        printRates: {
          A4: {
            black_and_white: { singleSidedMinor: 300, doubleSidedMinor: 500 },
            color: { singleSidedMinor: 1500, doubleSidedMinor: 2500 },
          },
          [cps.id]: {
            black_and_white: { singleSidedMinor: 2000, doubleSidedMinor: 3500 },
            color: { singleSidedMinor: 5000, doubleSidedMinor: 9000 },
          },
        },
      },
    });
    expect(patchColor.statusCode).toBe(200);

    // 5. Verify printer_01 and studio_two were untouched
    const listRes = await app.inject({
      method: 'GET',
      url: '/admin/studios/studio_one/printers',
      cookies,
    });
    expect(listRes.statusCode).toBe(200);
    const listBody = JSON.parse(listRes.payload);
    const p1 = listBody.printers.find((p: { id: string }) => p.id === 'printer_01');
    const p2 = listBody.printers.find((p: { id: string }) => p.id === createdColorId);
    expect(p1.supportedPaperSizes).toEqual(['A4']);
    expect(p1.customPaperSizes).toHaveLength(0);
    expect(p2.customPaperSizes).toHaveLength(1);
    expect(p2.printRates[cps.id].color.singleSidedMinor).toBe(5000);

    // 6. Toggle custom size off -> removed from printer supportedPaperSizes
    const toggleOff = await app.inject({
      method: 'PATCH',
      url: `/admin/studios/studio_one/paper-sizes/${cps.id}`,
      cookies,
      payload: { isEnabled: false },
    });
    expect(toggleOff.statusCode).toBe(200);
    const prnDoc = await db
      .collection('studio_printers')
      .findOne({ studioId: 'studio_one', id: createdColorId });
    expect(prnDoc?.supportedPaperSizes).not.toContain(cps.id);

    // 7. Operators can still read and update printer configuration after Admin edits (no admin lock)
    const ownerCookie = await login('owner@example.com');
    const opRead = await app.inject({
      method: 'GET',
      url: '/studios/studio_one/printers',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(opRead.statusCode).toBe(200);
    expect(JSON.parse(opRead.payload).adminManagedConfig).toBeUndefined();

    const opWrite = await app.inject({
      method: 'PATCH',
      url: `/studios/studio_one/printers/${createdColorId}/configuration`,
      cookies: { [ownerCookie.name]: ownerCookie.value },
      payload: { supportedPaperSizes: ['A4'] },
    });
    expect(opWrite.statusCode).toBe(200);
    expect(JSON.parse(opWrite.payload).printer.supportedPaperSizes).toEqual(['A4']);

    await app.close();
  });

  it('treats legacy maxActivePrinters as non-enforcing no-op across Admin read/write APIs and audit logs', async () => {
    const { app, db, login } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');
    const cookies = { [adminCookie.name]: adminCookie.value };

    // 1. Admin read APIs omit stored legacy maxActivePrinters while reporting unbounded capacity
    const [printersRes, detailsRes] = await Promise.all([
      app.inject({ method: 'GET', url: '/admin/studios/studio_one/printers', cookies }),
      app.inject({ method: 'GET', url: '/admin/studios/studio_one/details', cookies }),
    ]);
    expect(printersRes.statusCode).toBe(200);
    expect(detailsRes.statusCode).toBe(200);
    const printersBody = printersRes.json();
    const detailsBody = detailsRes.json();
    expect(printersBody.studio.maxActivePrinters).toBeUndefined();
    expect(printersBody.allowance.maxActivePrinters).toBeUndefined();
    expect(printersBody.allowance.remainingActiveCapacity).toBeUndefined();
    expect(printersBody.allowance.isLimitReached).toBe(false);
    expect(detailsBody.studio.maxActivePrinters).toBeUndefined();

    // 2. Legacy-only PATCH /print-settings is a 200 no-op: leaves DB untouched and writes no audit log
    const noopRes = await app.inject({
      method: 'PATCH',
      url: '/admin/studios/studio_one/print-settings',
      cookies,
      payload: { maxActivePrinters: 5 },
    });
    expect(noopRes.statusCode).toBe(200);
    expect(noopRes.json().settings.maxActivePrinters).toBeUndefined();

    const storedAfterNoop = await db.collection('studios').findOne({ id: 'studio_one' });
    expect(storedAfterNoop?.settings?.maxActivePrinters).toBe(2);
    const auditsAfterNoop = await db
      .collection('platform_audit_logs')
      .find({ targetId: 'studio_one', action: 'studio.print_settings_updated' })
      .toArray();
    expect(auditsAfterNoop).toHaveLength(0);

    // 3. Combined valid settings + legacy quota updates only valid settings without persisting quota
    const mixedRes = await app.inject({
      method: 'PATCH',
      url: '/admin/studios/studio_one/print-settings',
      cookies,
      payload: { maxActivePrinters: 5, autoApproveOrders: true, isAcceptingOrders: false },
    });
    expect(mixedRes.statusCode).toBe(200);
    expect(mixedRes.json().settings.maxActivePrinters).toBeUndefined();
    expect(mixedRes.json().settings.autoApproveOrders).toBe(true);
    expect(mixedRes.json().settings.isAcceptingOrders).toBe(false);

    const storedAfterMixed = await db.collection('studios').findOne({ id: 'studio_one' });
    expect(storedAfterMixed?.settings?.autoApproveOrders).toBe(true);
    expect(storedAfterMixed?.settings?.isAcceptingOrders).toBe(false);
    expect(storedAfterMixed?.settings?.maxActivePrinters).toBe(2);

    const auditsAfterMixed = await db
      .collection('platform_audit_logs')
      .find({ targetId: 'studio_one', action: 'studio.print_settings_updated' })
      .toArray();
    expect(auditsAfterMixed).toHaveLength(1);
    expect(auditsAfterMixed[0]?.metadata).not.toHaveProperty('maxActivePrinters');

    await app.close();
  });
});
