import { describe, expect, it, vi } from 'vitest';
import { PublicStudioSchema } from '@snapprint/contracts';
import { createTestApp } from './auth-test-helper.js';
import { AGENT_HEARTBEAT_TIMEOUT_MS } from './repositories/agent-device.repository.js';
import { getStudioActivePrintersAndCapabilities } from './repositories/printer-allowance.repository.js';
import {
  checkStudioCheckoutAvailability,
  upsertStudioSubscription,
} from './repositories/subscription.repository.js';

describe('Phase 4: Single-query storefront liveness & availability evaluation', () => {
  async function seedStudioWithOtherTenant() {
    const ctx = await createTestApp();
    const studioId = 'std_live_query_1';
    const otherStudioId = 'std_other_tenant_2';

    ctx.studios.push(
      {
        id: studioId,
        slug: 'single-query-shop',
        name: 'Single Query Shop',
        status: 'active',
        settings: { currency: 'INR', autoApproveOrders: false },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: otherStudioId,
        slug: 'other-tenant-shop',
        name: 'Other Tenant Shop',
        status: 'active',
        settings: { currency: 'INR', autoApproveOrders: false },
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    );

    await upsertStudioSubscription(ctx.db, {
      studioId,
      plan: 'quarterly',
      status: 'active',
      startsAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86_400_000 * 30).toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Seed an active online agent + printer for another tenant to ensure tenant isolation
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_other_online',
      studioId: otherStudioId,
      hostname: 'OTHER-PC',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      deviceToken: 'dvt_other_online',
      status: 'active',
      lastHeartbeatAt: new Date(),
      createdAt: new Date(),
    });
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_other_online',
      studioId: otherStudioId,
      deviceId: 'dev_other_online',
      name: 'Other Printer',
      driverName: 'Other Driver',
      role: 'primary',
      isColorSupported: true,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      capabilityProvenance: 'unverified',
      status: 'online',
      isDefaultOsPrinter: true,
      isOsInstalled: true,
      lastSeenAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return { ctx, studioId, otherStudioId };
  }

  function spyAgentCollectionCalls(ctx: Awaited<ReturnType<typeof createTestApp>>) {
    let agentReads = 0;
    const originalCollection = ctx.db.collection.bind(ctx.db);
    vi.spyOn(ctx.db, 'collection').mockImplementation(((name: string) => {
      if (name === 'agent_devices') agentReads += 1;
      return originalCollection(name as never);
    }) as typeof ctx.db.collection);
    return () => agentReads;
  }

  it('queries agent_devices only once per GET /public/studios/:slug and handles empty printers & offline/online agents', async () => {
    const { ctx, studioId } = await seedStudioWithOtherTenant();
    const getAgentReads = spyAgentCollectionCalls(ctx);

    // 1. Online agent present, but 0 configured printers -> still reads agent_devices once & blocks orders
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_sq_1',
      studioId,
      hostname: 'SHOP-PC-1',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      deviceToken: 'dvt_sq_1',
      status: 'active',
      lastHeartbeatAt: new Date(),
      createdAt: new Date(),
    });

    const readsBeforeEmpty = getAgentReads();
    const emptyRes = await ctx.app.inject({
      method: 'GET',
      url: '/public/studios/single-query-shop',
    });
    expect(emptyRes.statusCode).toBe(200);
    expect(getAgentReads() - readsBeforeEmpty).toBe(1);
    const emptyBody = PublicStudioSchema.parse(emptyRes.json());
    expect(emptyBody.isAcceptingOrders).toBe(false);

    // Verify helper preserves NO_ACTIVE_PRINTER when agent is online with empty fleet
    const emptyDecision = await checkStudioCheckoutAvailability(ctx.db, {
      id: studioId,
      status: 'active',
      settings: { isAcceptingOrders: true },
    });
    expect(emptyDecision).toEqual({ allowed: false, reason: 'NO_ACTIVE_PRINTER' });

    // 2. Add printer bound to dev_sq_1 and an offline second agent -> single read & available
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_sq_stale',
      studioId,
      hostname: 'SHOP-PC-2',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      deviceToken: 'dvt_sq_2',
      status: 'active',
      lastHeartbeatAt: new Date(Date.now() - AGENT_HEARTBEAT_TIMEOUT_MS - 5000),
      createdAt: new Date(),
    });
    await ctx.db.collection('studio_printers').insertMany([
      {
        id: 'prn_sq_stale',
        studioId,
        deviceId: 'dev_sq_stale',
        name: 'Stale PC Color',
        driverName: 'Color Driver',
        role: 'primary',
        isColorSupported: true,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'unsupported',
        supportedDuplexSizes: [],
        capabilityProvenance: 'unverified',
        status: 'online',
        isDefaultOsPrinter: false,
        isOsInstalled: true,
        lastSeenAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'prn_sq_live',
        studioId,
        deviceId: 'dev_sq_1',
        name: 'Live PC Mono',
        driverName: 'Mono Driver',
        role: 'primary',
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'unsupported',
        supportedDuplexSizes: [],
        capabilityProvenance: 'unverified',
        status: 'online',
        isDefaultOsPrinter: true,
        isOsInstalled: true,
        lastSeenAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const readsBeforeLive = getAgentReads();
    const liveRes = await ctx.app.inject({
      method: 'GET',
      url: '/public/studios/single-query-shop',
    });
    expect(liveRes.statusCode).toBe(200);
    expect(getAgentReads() - readsBeforeLive).toBe(1);
    const liveBody = PublicStudioSchema.parse(liveRes.json());
    expect(liveBody.isAcceptingOrders).toBe(true);
    // Stale agent's color printer is excluded by liveness, while live agent's B&W printer stays active
    expect(liveBody.capabilities?.supportsColor).toBe(false);
    expect(liveBody.capabilities?.supportsBlackAndWhite).toBe(true);

    // 3. Expire dev_sq_1 heartbeat -> agent offline in single query
    await ctx.db
      .collection('agent_devices')
      .updateOne(
        { studioId, deviceId: 'dev_sq_1' },
        { $set: { lastHeartbeatAt: new Date(Date.now() - AGENT_HEARTBEAT_TIMEOUT_MS - 1000) } }
      );
    const readsBeforeOffline = getAgentReads();
    const fleetAfterExpiry = await getStudioActivePrintersAndCapabilities(ctx.db, studioId);
    expect(getAgentReads() - readsBeforeOffline).toBe(1);
    expect(fleetAfterExpiry.hasOnlineAgent).toBe(false);
    expect(fleetAfterExpiry.activePrinters).toHaveLength(0);

    const offlineDecision = await checkStudioCheckoutAvailability(ctx.db, {
      id: studioId,
      status: 'active',
      settings: { isAcceptingOrders: true },
    });
    expect(offlineDecision).toEqual({ allowed: false, reason: 'AGENT_OFFLINE' });
  });
});
