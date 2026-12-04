import { FastifyInstance } from 'fastify';
import { Db } from 'mongodb';
import {
  AgentJobStatusUpdateRequestSchema,
  AgentPendingJobsQuerySchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { authenticateAgentDevice } from './plugins/agent-auth.js';
import { claimEligibleStudioJobs, maybeSweepStalledJobs } from './printer-job-claim-helper.js';
import { updateOrderStatus } from './repositories/order.repository.js';
import { findPhotoAssetByStudioAndAssetId } from './repositories/photo-asset.repository.js';
import {
  findPrintJobById,
  findPrintJobsByOrderId,
  toPrintJobRecord,
  updatePrintJobStatus,
} from './repositories/printer.repository.js';
import {
  getStudioSubscription,
  isJobEntitledForFulfillment,
} from './repositories/subscription.repository.js';
import { getStorageService, StorageService } from './storage/storage-service.js';
import {
  closeAllJobWaiters,
  getStudioWakeupGeneration,
  waitForStudioPendingJobs,
} from './studio-job-wakeup.js';
import { emitClaimedJobEvents, emitJobStatusUpdateEvents } from './studio-events.js';

export interface PrinterJobRoutesOptions {
  db?: Db;
  storage?: StorageService;
}

export async function registerPrinterJobRoutes(
  app: FastifyInstance,
  opts?: PrinterJobRoutesOptions
): Promise<void> {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const getEffectiveStorage = (): StorageService => opts?.storage ?? getStorageService();

  app.addHook('onClose', async () => closeAllJobWaiters());

  // 1. Device Agent: Fetch & Claim Pending Jobs (supports optional ?waitMs= long-polling)
  app.get('/agent/jobs/pending', async (request, reply) => {
    const db = getEffectiveDb();
    const device = await authenticateAgentDevice(request, reply, db);
    if (!device) return;

    const queryParsed = AgentPendingJobsQuerySchema.safeParse(request.query);
    const waitMs = queryParsed.success ? queryParsed.data.waitMs : 0;

    await maybeSweepStalledJobs(db, device.studioId);
    const wakeupGen = getStudioWakeupGeneration(device.studioId);
    const immediateJobs = await claimEligibleStudioJobs(db, device.studioId, device.deviceId);
    if (immediateJobs.length > 0 || waitMs <= 0) {
      emitClaimedJobEvents(device.studioId, immediateJobs);
      return reply.send({ jobs: immediateJobs.map(toPrintJobRecord) });
    }

    const outcome = await waitForStudioPendingJobs(device.studioId, waitMs, wakeupGen, {
      onClose: (cb) =>
        reply.raw.once('close', () => {
          if (!reply.raw.writableEnded) cb();
        }),
      isClosed: () => reply.raw.destroyed,
    });
    if (outcome !== 'notified' || reply.raw.destroyed) {
      return reply.send({ jobs: [] });
    }

    const wokeJobs = await claimEligibleStudioJobs(db, device.studioId, device.deviceId);
    emitClaimedJobEvents(device.studioId, wokeJobs);
    return reply.send({ jobs: wokeJobs.map(toPrintJobRecord) });
  });

  // 2. Device Agent: Stream Document File
  app.get<{ Params: { jobId: string } }>('/agent/jobs/:jobId/document', async (request, reply) => {
    const db = getEffectiveDb();
    const device = await authenticateAgentDevice(request, reply, db);
    if (!device) return;

    const job = await findPrintJobById(db, device.studioId, request.params.jobId);
    if (!job) {
      return reply
        .status(404)
        .send({ statusCode: 404, code: 'JOB_NOT_FOUND', message: 'Print job not found.' });
    }

    if (job.claimedByDeviceId && job.claimedByDeviceId !== device.deviceId) {
      return reply.status(403).send({
        statusCode: 403,
        code: 'JOB_CLAIM_CONFLICT',
        message: 'Print job lease is claimed by another device.',
      });
    }

    const sub = await getStudioSubscription(db, device.studioId);
    const entitled = await isJobEntitledForFulfillment(db, device.studioId, job.orderId, sub);
    if (!entitled) {
      return reply.status(403).send({
        statusCode: 403,
        code: 'SUBSCRIPTION_EXPIRED',
        message: 'Print job is not entitled for physical spooling under current subscription.',
      });
    }

    const asset = await findPhotoAssetByStudioAndAssetId(db, device.studioId, job.assetId);
    if (!asset) {
      return reply
        .status(404)
        .send({ statusCode: 404, code: 'ASSET_NOT_FOUND', message: 'Document asset not found.' });
    }

    const binary = await getEffectiveStorage().get(asset.storageKey);
    if (!binary) {
      return reply.status(404).send({
        statusCode: 404,
        code: 'DOCUMENT_FILE_NOT_FOUND',
        message: 'Document file binary not found in storage.',
      });
    }

    reply.header('Content-Type', binary.mimeType || 'application/octet-stream');
    reply.header(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(job.filename)}"`
    );
    return reply.send(Buffer.from(binary.data));
  });

  // 3. Device Agent: Update Job Status (processing, completed, failed)
  app.post<{ Params: { jobId: string } }>('/agent/jobs/:jobId/status', async (request, reply) => {
    const db = getEffectiveDb();
    const device = await authenticateAgentDevice(request, reply, db);
    if (!device) return;

    const job = await findPrintJobById(db, device.studioId, request.params.jobId);
    if (!job) {
      return reply
        .status(404)
        .send({ statusCode: 404, code: 'JOB_NOT_FOUND', message: 'Print job not found.' });
    }

    const body = AgentJobStatusUpdateRequestSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid job status payload.',
      });
    }

    const updated = await updatePrintJobStatus(
      db,
      device.studioId,
      job.jobId,
      body.data.status,
      body.data.errorMessage,
      device.deviceId,
      { pagesPrinted: body.data.pagesPrinted, totalPages: body.data.totalPages }
    );
    if (!updated) {
      return reply.status(409).send({
        statusCode: 409,
        code: 'JOB_CLAIM_CONFLICT',
        message: 'Print job lease expired or claimed by another device.',
      });
    }

    let orderReady = false;
    if (body.data.status === 'completed') {
      const siblingJobs = await findPrintJobsByOrderId(db, job.orderId, device.studioId);
      const allDone =
        siblingJobs.length > 0 &&
        siblingJobs.every((j) => (j.jobId === job.jobId ? true : j.status === 'completed'));
      if (allDone) {
        await updateOrderStatus(db, job.studioId, job.orderId, 'ready', {
          eventId: `evt_ready_${Date.now()}`,
          fromStatus: 'processing',
          toStatus: 'ready',
          timestamp: new Date().toISOString(),
          reason: 'All print jobs physically printed by agent spooler.',
        });
        orderReady = true;
      }
    }

    emitJobStatusUpdateEvents(
      device.studioId,
      job.orderId,
      job.jobId,
      body.data.status,
      orderReady
    );
    return reply.send({ success: true, jobId: job.jobId, status: body.data.status });
  });
}
