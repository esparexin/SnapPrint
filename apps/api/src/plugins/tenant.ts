import { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { StudioIdSchema } from '@snapprint/contracts';

declare module 'fastify' {
  interface FastifyRequest {
    studioId?: string;
  }
}

export interface TenantExtractionOptions {
  missingCode?: string;
  missingMessage?: string;
  invalidCode?: string;
  invalidMessage?: string;
}

export function extractValidatedTenantId(
  request: FastifyRequest,
  reply: FastifyReply,
  options: TenantExtractionOptions = {}
): string | null {
  const params = request.params as Record<string, string> | undefined;
  const headerId = request.headers['x-studio-id'] as string | undefined;
  const paramId = params?.studioId;

  if (headerId && paramId && headerId !== paramId) {
    reply.status(400).send({
      statusCode: 400,
      code: 'TENANT_ID_CONFLICT',
      message: `Conflicting tenant identifiers: header x-studio-id '${headerId}' does not match route parameter studioId '${paramId}'.`,
    });
    return null;
  }

  const rawId = paramId || headerId;
  if (!rawId) {
    reply.status(400).send({
      statusCode: 400,
      code: options.missingCode ?? 'MISSING_TENANT_ID',
      message:
        options.missingMessage ??
        'Tenant context required. Provide x-studio-id header or studioId route parameter.',
    });
    return null;
  }

  const parseResult = StudioIdSchema.safeParse(rawId);
  if (!parseResult.success) {
    reply.status(400).send({
      statusCode: 400,
      code: options.invalidCode ?? 'INVALID_TENANT_ID',
      message:
        options.invalidMessage ??
        'Invalid studioId format. Must be lowercase alphanumeric, dashes, or underscores.',
    });
    return null;
  }

  return parseResult.data;
}

export async function requireTenant(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const validStudioId = extractValidatedTenantId(request, reply);
  if (validStudioId) request.studioId = validStudioId;
}

export const tenantPlugin: FastifyPluginAsync = async (app) => {
  if (!app.hasRequestDecorator('studioId')) {
    app.decorateRequest('studioId', undefined);
  }
};
