import { createHash } from 'node:crypto';
import type { FastifyRequest } from 'fastify';

/**
 * Keys authenticated `/agent/*` requests by a SHA-256 prefix of `x-device-token`
 * so background print-agent polling does not consume the shop's shared NAT IP quota.
 */
export function buildRateLimitKey(req: Pick<FastifyRequest, 'ip' | 'url' | 'headers'>): string {
  const rawToken = req.headers['x-device-token'];
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (token.length > 0 && req.url.startsWith('/agent/')) {
    const digest = createHash('sha256').update(token).digest('hex').slice(0, 16);
    return `agent:${digest}`;
  }
  return req.ip;
}
