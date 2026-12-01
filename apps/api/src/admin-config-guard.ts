import { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Blocks studio-level configuration mutations by non-admin operators once Platform Admin
 * has taken central management of the studio's printer configuration.
 */
export function rejectIfAdminManagedConfig(
  request: FastifyRequest,
  reply: FastifyReply,
  resourceLabel = 'Printer configuration and pricing'
): boolean {
  if (
    request.operator?.studio?.settings.adminManagedConfig === true &&
    request.operator.role !== 'platform_admin'
  ) {
    reply.status(403).send({
      statusCode: 403,
      code: 'ADMIN_MANAGED_CONFIG',
      message: `${resourceLabel} are centrally managed by Platform Admin.`,
    });
    return true;
  }
  return false;
}
