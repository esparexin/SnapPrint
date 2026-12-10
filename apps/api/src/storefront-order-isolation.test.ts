import { describe, expect, it } from 'vitest';
import { makeRetentionAsset, seedRetentionEnv } from './document-retention-test-helper.js';
import { createOrderRecordIdempotent } from './order-submission-helper.js';
import {
  claimSessionAssetForDeletion,
  pinPhotoAssetsForOrder,
  unpinPhotoAssetsForOrder,
} from './repositories/order-asset-admission.repository.js';

async function seedPdf(
  env: Awaited<ReturnType<typeof seedRetentionEnv>>,
  sessionId: string,
  assetId: string,
  name: string
) {
  const asset = {
    ...makeRetentionAsset(env.studioId, sessionId, assetId, new Date(), name),
    pageCount: 1,
  };
  env.photoAssets.push(asset);
  await env.storage.put(asset.storageKey, Buffer.from(`%PDF-${name}`), 'application/pdf');
  return asset;
}

describe('Storefront Draft Isolation, Consecutive Orders & Delete Race Safety', () => {
  it('excludes ordered assets from GET /assets, keeps idempotency under retries, and isolates 5 consecutive orders plus unpaid pending orders', async () => {
    const env = await seedRetentionEnv();
    const postOrder = (sId: string, tok: string, idem: string, assetId: string) =>
      env.app.inject({
        method: 'POST',
        url: `/public/studios/${env.slug}/sessions/${sId}/orders`,
        headers: { authorization: `Bearer ${tok}` },
        payload: { idempotencyKey: idem, items: [{ assetId, copies: 1 }] },
      });

    const unpaidAsset = {
      ...makeRetentionAsset(
        env.studioId,
        env.sessionId,
        'asset_unpaid_000001',
        new Date(),
        'u.pdf'
      ),
      pageCount: 1,
    };
    env.photoAssets.push(unpaidAsset);
    await env.storage.put(unpaidAsset.storageKey, Buffer.from('%PDF-1.4'), 'application/pdf');
    const unpaidRes = await postOrder(
      env.sessionId,
      env.token,
      'idem_unpaid_0',
      unpaidAsset.assetId
    );
    expect(unpaidRes.statusCode).toBe(201);
    const unpaidOrderId = unpaidRes.json().orderId as string;

    const createdOrderIds: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const sessRes = await env.app.inject({
        method: 'POST',
        url: `/public/studios/${env.slug}/sessions`,
      });
      const { session, token } = sessRes.json();
      const asset = {
        ...makeRetentionAsset(
          env.studioId,
          session.sessionId,
          `asset_seq_0000000${i}`,
          new Date(),
          `doc-${i}.pdf`
        ),
        pageCount: 1,
      };
      env.photoAssets.push(asset);
      await env.storage.put(asset.storageKey, Buffer.from(`%PDF-${i}`), 'application/pdf');

      const beforeList = await env.app.inject({
        method: 'GET',
        url: `/public/studios/${env.slug}/sessions/${session.sessionId}/assets`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(beforeList.json().assets.map((a: { assetId: string }) => a.assetId)).toEqual([
        asset.assetId,
      ]);

      const r1 = await postOrder(session.sessionId, token, `idem_seq_${i}`, asset.assetId);
      const r2 = await postOrder(session.sessionId, token, `idem_seq_${i}`, asset.assetId);
      expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 201]);
      expect(r1.json().orderId).toBe(r2.json().orderId);
      const orderId = r1.json().orderId as string;
      createdOrderIds.push(orderId);
      if (i === 1) {
        const conflict = await env.app.inject({
          method: 'POST',
          url: `/public/studios/${env.slug}/sessions/${session.sessionId}/orders`,
          headers: { authorization: `Bearer ${token}` },
          payload: {
            idempotencyKey: `idem_seq_${i}`,
            items: [{ assetId: asset.assetId, copies: 2 }],
          },
        });
        expect(conflict.statusCode).toBe(409);
        expect(conflict.json().code).toBe('IDEMPOTENCY_CONFLICT');
      }

      const afterList = await env.app.inject({
        method: 'GET',
        url: `/public/studios/${env.slug}/sessions/${session.sessionId}/assets`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(afterList.json().assets).toEqual([]);
      expect(await env.storage.get(asset.storageKey)).not.toBeNull();

      const payRes = await env.app.inject({
        method: 'POST',
        url: `/studios/${env.studioId}/orders/${orderId}/payments/counter`,
        headers: { cookie: `${env.cookie.name}=${env.cookie.value}` },
        payload: { amountMinor: r1.json().totalAmountMinor, method: 'counter_cash' },
      });
      expect(payRes.statusCode).toBe(200);
    }

    expect(new Set(createdOrderIds).size).toBe(5);
    const jobs = await env.db.collection('print_jobs').find({ studioId: env.studioId }).toArray();
    expect(jobs).toHaveLength(5);
    expect(jobs.some((j) => j.orderId === unpaidOrderId)).toBe(false);
  });

  it('prevents concurrent DELETE and POST /orders from creating an order referencing a deleted file', async () => {
    const env = await seedRetentionEnv();
    const assetA = await seedPdf(env, env.sessionId, 'asset_race_pin_0001', 'pin.pdf');
    const assetB = await seedPdf(env, env.sessionId, 'asset_race_del_0002', 'del.pdf');

    // Scenario A: POST /orders holds pendingOrderRefs pin before insertOne finishes -> DELETE gets 409 and file survives
    let releaseInsert!: () => void;
    let notifyEnteredInsert!: () => void;
    const insertGate = new Promise<void>((res) => (releaseInsert = res));
    const enteredInsert = new Promise<void>((res) => (notifyEnteredInsert = res));
    const origCollection = env.db.collection.bind(env.db);
    (env.db as { collection: typeof env.db.collection }).collection = ((name: string) => {
      const col = origCollection(name);
      if (name !== 'orders') return col;
      const origInsertOne = col.insertOne.bind(col);
      return {
        ...col,
        insertOne: async (doc: unknown) => {
          notifyEnteredInsert();
          await insertGate;
          return origInsertOne(doc as never);
        },
      };
    }) as typeof env.db.collection;

    const pendingOrderPromise = env.app.inject({
      method: 'POST',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/orders`,
      headers: { authorization: `Bearer ${env.token}` },
      payload: { idempotencyKey: 'idem_race_pin_1', items: [{ assetId: assetA.assetId }] },
    });
    await enteredInsert;

    const blockedDeleteRes = await env.app.inject({
      method: 'DELETE',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/assets/${assetA.assetId}`,
      headers: { authorization: `Bearer ${env.token}` },
    });
    expect(blockedDeleteRes.statusCode).toBe(409);
    expect(blockedDeleteRes.json().code).toBe('ASSET_IN_ORDER');
    expect(await env.storage.get(assetA.storageKey)).not.toBeNull();

    releaseInsert();
    const completedOrderRes = await pendingOrderPromise;
    expect(completedOrderRes.statusCode).toBe(201);
    (env.db as { collection: typeof env.db.collection }).collection = origCollection;

    // Scenario B: DELETE wins atomic findOneAndDelete first -> concurrent POST /orders fails with 404
    const delRes = await env.app.inject({
      method: 'DELETE',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/assets/${assetB.assetId}`,
      headers: { authorization: `Bearer ${env.token}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(await env.storage.get(assetB.storageKey)).toBeNull();

    const orderAfterDeleteRes = await env.app.inject({
      method: 'POST',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/orders`,
      headers: { authorization: `Bearer ${env.token}` },
      payload: { idempotencyKey: 'idem_race_del_2', items: [{ assetId: assetB.assetId }] },
    });
    expect(orderAfterDeleteRes.statusCode).toBe(404);
    expect(
      await env.db.collection('orders').countDocuments({ 'items.assetId': assetB.assetId })
    ).toBe(0);

    // Direct helper check: pin -> claim busy -> unpin -> expired crash pin auto-recovers
    const assetC = await seedPdf(env, env.sessionId, 'asset_race_unit_003', 'u.pdf');
    expect(
      await pinPhotoAssetsForOrder(env.db, env.studioId, env.sessionId, [assetC.assetId])
    ).toBe(true);
    expect(
      (await claimSessionAssetForDeletion(env.db, env.studioId, env.sessionId, assetC.assetId))
        .status
    ).toBe('busy');
    await unpinPhotoAssetsForOrder(env.db, env.studioId, env.sessionId, [assetC.assetId]);
    expect(
      await pinPhotoAssetsForOrder(
        env.db,
        env.studioId,
        env.sessionId,
        [assetC.assetId],
        new Date(Date.now() - 120_000)
      )
    ).toBe(true);
    // Stale expired crash pin (>= 60s old) auto-recovers so deletion is not wedged
    expect(
      (await claimSessionAssetForDeletion(env.db, env.studioId, env.sessionId, assetC.assetId))
        .status
    ).toBe('claimed');

    // Duplicate-key 11000 conflict inside createOrderRecordIdempotent resolves to existing order cleanly
    const existingOrder = completedOrderRes.json();
    const origCol = env.db.collection.bind(env.db);
    (env.db as { collection: typeof env.db.collection }).collection = ((name: string) => {
      const col = origCol(name);
      if (name !== 'orders') return col;
      return {
        ...col,
        insertOne: async () => {
          throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
        },
      };
    }) as typeof env.db.collection;
    const dupRes = await createOrderRecordIdempotent(env.db, {
      ...existingOrder,
      orderId: 'ord_duplicate_race_ignored',
      orderNumber: 'ORD-IGNORED',
    });
    expect(dupRes.created).toBe(false);
    expect(dupRes.order.orderId).toBe(existingOrder.orderId);
  });
});
