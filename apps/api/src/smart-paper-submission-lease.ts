import { createHash, randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import type { FastifyBaseLogger } from 'fastify';
import type { OrderSubmissionRequest } from '@snapprint/contracts';
import { extendOrderAssetPins } from './repositories/order-asset-admission.repository.js';
import {
  acquireWorkerLease,
  releaseWorkerLease,
  renewWorkerLease,
} from './repositories/photo-asset-retention.repository.js';
import { SmartPaperOrderError } from './smart-paper-order-validation.js';
import { measureStorefront } from './storefront-performance.js';

const LEASE_MS = 45_000;
const RENEW_MS = 15_000;

export function fingerprintOrderRequest(sessionId: string, payload: OrderSubmissionRequest) {
  return createHash('sha256')
    .update(
      JSON.stringify([
        sessionId,
        payload.customerName?.trim() || '',
        payload.customerPhone?.trim() || '',
        payload.notes?.trim() || '',
        payload.items,
        payload.smartPaperLayout,
      ])
    )
    .digest('hex');
}

export async function claimSmartPaperSubmission(options: {
  db: Db;
  studioId: string;
  sessionId: string;
  key: string;
  log?: FastifyBaseLogger;
}) {
  const { db, studioId, sessionId, key, log } = options;
  const digest = createHash('sha256')
    .update(JSON.stringify([studioId, key]))
    .digest('hex');
  const leaseId = `smart_paper_submission:${digest}`;
  const holderId = randomUUID();
  if (
    !(await measureStorefront('mongo.submission_lease', () =>
      acquireWorkerLease(db, leaseId, holderId, LEASE_MS)
    ))
  )
    return null;

  let assetIds: readonly string[] = [];
  let lost = false;
  let renewing: Promise<void> | undefined;
  let lastRenewal = Date.now();
  function ensureOwnership() {
    if (lost || Date.now() - lastRenewal >= LEASE_MS) {
      throw new SmartPaperOrderError(
        409,
        'ORDER_SUBMISSION_IN_PROGRESS',
        'Order preparation was interrupted. Please try again.'
      );
    }
  }
  function renew() {
    renewing ??= (async () => {
      const now = new Date();
      try {
        const owned = await renewWorkerLease(db, leaseId, holderId, LEASE_MS, now);
        const pinned =
          owned &&
          (assetIds.length === 0 ||
            (await extendOrderAssetPins(db, studioId, sessionId, assetIds, now)));
        if (pinned) lastRenewal = now.getTime();
        else lost = true;
      } catch (err) {
        lost = true;
        log?.warn(
          { errName: err instanceof Error ? err.name : undefined },
          'Smart Paper submission lease renewal failed'
        );
      }
    })().finally(() => {
      renewing = undefined;
    });
    return renewing;
  }
  const interval = setInterval(() => void renew(), RENEW_MS);
  interval.unref();
  return {
    pin(ids: readonly string[]) {
      assetIds = ids;
    },
    async assertActive() {
      if (renewing) await renewing;
      ensureOwnership();
    },
    async fence() {
      if (renewing) await renewing;
      ensureOwnership();
      await renew();
      ensureOwnership();
    },
    async canUnpin() {
      clearInterval(interval);
      await renewing;
      return !lost && Date.now() - lastRenewal < LEASE_MS;
    },
    async release() {
      clearInterval(interval);
      await renewing;
      await releaseWorkerLease(db, leaseId, holderId).catch((err: unknown) => {
        log?.warn(
          { errName: err instanceof Error ? err.name : undefined },
          'Smart Paper submission lease release failed'
        );
      });
    },
  };
}
