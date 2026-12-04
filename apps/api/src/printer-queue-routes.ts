import { FastifyInstance } from 'fastify';
import { Db } from 'mongodb';
import {
  AgentQueueResponseSchema,
  StudioPrintJobsQuerySchema,
  StudioPrintJobsResponseSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { authenticateAgentDevice } from './plugins/agent-auth.js';
import { requireStudioPermission } from './plugins/authorization.js';
import {
  getAgentQueueSnapshot,
  listEnrichedPrintJobsByStudio,
} from './repositories/print-job-queue.repository.js';

export interface PrinterQueueRoutesOptions {
  db?: Db;
}

export async function registerPrinterQueueRoutes(
  app: FastifyInstance,
  opts?: PrinterQueueRoutesOptions
): Promise<void> {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // 1. Device Agent: Read-Only Live Print Queue & Incoming Orders (Non-Mutating)
  app.get('/agent/queue', async (request, reply) => {
    const db = getEffectiveDb();
    const device = await authenticateAgentDevice(request, reply, db);
    if (!device) return;

    const snapshot = await getAgentQueueSnapshot(db, device.studioId);
    return reply.send(AgentQueueResponseSchema.parse(snapshot));
  });

  // 2. Operator Portal: Paginated Studio Print Queue
  app.get<{
    Params: { studioId: string };
    Querystring: { status?: string; limit?: string; skip?: string };
  }>(
    '/studios/:studioId/jobs',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const parsed = StudioPrintJobsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid print queue query parameters.',
        });
      }

      const db = getEffectiveDb();
      const result = await listEnrichedPrintJobsByStudio(db, request.studioId!, parsed.data);
      return reply.send(StudioPrintJobsResponseSchema.parse(result));
    }
  );
}
