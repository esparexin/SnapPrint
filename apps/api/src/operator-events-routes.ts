import { randomUUID } from 'node:crypto';
import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import { StudioRealtimeEvent, StudioRealtimeEventSchema } from '@snapprint/contracts';
import { getDb } from './db.js';
import { requireStudioPermission } from './plugins/authorization.js';
import { subscribeStudioEvents } from './studio-events.js';

export interface OperatorEventsRouteOptions {
  db?: Db;
}

function writeSseEvent(raw: NodeJS.WritableStream, event: StudioRealtimeEvent): void {
  raw.write(`event: ${event.type}\n`);
  raw.write(`id: ${event.eventId}\n`);
  raw.write(`data: ${JSON.stringify(event)}\n\n`);
}

export const operatorEventsRoutes: FastifyPluginAsync<OperatorEventsRouteOptions> = async (
  app,
  opts
) => {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  app.get<{ Params: { studioId: string } }>(
    '/studios/:studioId/events',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const studioId = request.studioId!;
      reply.hijack();

      const headers: Record<string, string | number | string[]> = {};
      for (const [key, value] of Object.entries(reply.getHeaders())) {
        if (value !== undefined) headers[key] = value as string | number | string[];
      }
      headers['Content-Type'] = 'text/event-stream; charset=utf-8';
      headers['Cache-Control'] = 'no-cache, no-transform';
      headers['Connection'] = 'keep-alive';
      headers['X-Accel-Buffering'] = 'no';

      reply.raw.writeHead(200, headers);

      const connectedEvt = StudioRealtimeEventSchema.parse({
        eventId: `evt_conn_${Date.now()}_${randomUUID().slice(0, 6)}`,
        type: 'connected',
        studioId,
        timestamp: new Date().toISOString(),
      });
      writeSseEvent(reply.raw, connectedEvt);

      const unsubscribe = subscribeStudioEvents(studioId, (evt) => {
        try {
          writeSseEvent(reply.raw, evt);
        } catch {
          // Stream closed; cleanup fires on 'close'
        }
      });

      const keepalive = setInterval(() => {
        try {
          reply.raw.write(': keepalive\n\n');
        } catch {
          // Stream closed
        }
      }, 25_000);

      request.raw.on('close', () => {
        clearInterval(keepalive);
        unsubscribe();
      });
    }
  );
};
