import { FastifyReply, FastifyRequest } from 'fastify';
import { Db } from 'mongodb';
import { findActiveOrUnboundDevice } from '../repositories/printer.repository.js';

export type AuthenticatedAgentDevice = NonNullable<
  Awaited<ReturnType<typeof findActiveOrUnboundDevice>>['device']
>;

export async function authenticateAgentDevice(
  request: FastifyRequest,
  reply: FastifyReply,
  db: Db
): Promise<AuthenticatedAgentDevice | null> {
  const token = request.headers['x-device-token'] as string | undefined;
  if (!token) {
    reply.status(401).send({
      statusCode: 401,
      code: 'DEVICE_UNAUTHORIZED',
      message: 'Missing x-device-token header.',
    });
    return null;
  }

  const { device, isUnbound } = await findActiveOrUnboundDevice(db, token);
  if (isUnbound) {
    reply.status(401).send({
      statusCode: 401,
      code: 'DEVICE_UNBOUND',
      message: 'This workstation was unbound by the operator.',
    });
    return null;
  }
  if (!device) {
    reply.status(401).send({
      statusCode: 401,
      code: 'DEVICE_UNAUTHORIZED',
      message: 'Invalid or revoked device token.',
    });
    return null;
  }

  return device;
}
