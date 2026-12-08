import { FastifyReply, FastifyRequest } from 'fastify';
import { Db } from 'mongodb';
import { OperatorSession, User, UserMembership } from '@snapprint/contracts';
import {
  evaluateOperatorSessionState,
  isMeaningfulOperatorActivity,
  OPERATOR_SESSION_RENEWAL_THRESHOLD_HOURS,
  resolveOperatorSessionPolicy,
} from '@snapprint/domain';
import {
  checkCsrfOrigin,
  getOperatorTokenFromCookies,
  hashSessionToken,
  OPERATOR_COOKIE_NAME_PROD,
  setOperatorSessionCookie,
} from '../auth-utils.js';
import { DEFAULT_CORS_ALLOWED_ORIGINS } from '../cors.js';
import { findUserMemberships } from '../repositories/membership.repository.js';
import {
  findActiveOperatorSession,
  renewOperatorSession,
} from '../repositories/operator-session.repository.js';
import { findUserById } from '../repositories/user.repository.js';

export interface AuthRuntimeConfig {
  cookieSecure?: boolean;
  corsAllowedOrigins?: string;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function sendAuthError(
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string
): null {
  reply.status(statusCode).send({ statusCode, code, message });
  return null;
}

export async function authenticateAndRefreshOperator(
  request: FastifyRequest,
  reply: FastifyReply,
  db: Db
): Promise<{ user: User; session: OperatorSession; memberships: UserMembership[] } | null> {
  const srv = request.server as { authRuntimeConfig?: AuthRuntimeConfig };
  const allowedOrigins =
    srv.authRuntimeConfig?.corsAllowedOrigins ??
    process.env.CORS_ALLOWED_ORIGINS ??
    DEFAULT_CORS_ALLOWED_ORIGINS;
  if (
    MUTATING_METHODS.has(request.method.toUpperCase()) &&
    !checkCsrfOrigin(request.headers.origin, allowedOrigins, reply)
  ) {
    return null;
  }

  const rawToken = getOperatorTokenFromCookies(request.cookies);
  if (!rawToken) {
    return sendAuthError(
      reply,
      401,
      'UNAUTHORIZED',
      'Authentication required. No session cookie provided.'
    );
  }

  const now = new Date();
  const sessionId = hashSessionToken(rawToken);
  const existingSession = await findActiveOperatorSession(db, sessionId, now);
  if (!existingSession) {
    return sendAuthError(
      reply,
      401,
      'INVALID_SESSION',
      'Session is invalid, expired, or has been revoked.'
    );
  }

  const user = await findUserById(db, existingSession.userId);
  if (!user || user.status !== 'active') {
    return sendAuthError(
      reply,
      401,
      'USER_INACTIVE',
      'Operator account is suspended or no longer active.'
    );
  }

  const memberships = await findUserMemberships(db, user.id);
  const evalState = evaluateOperatorSessionState(
    existingSession,
    resolveOperatorSessionPolicy(memberships),
    now
  );
  if (!evalState.valid) {
    return sendAuthError(
      reply,
      401,
      'INVALID_SESSION',
      'Session is invalid, expired, or has been revoked.'
    );
  }

  const meaningful = isMeaningfulOperatorActivity(request.method, request.url);
  if ((!evalState.shouldRenew || !meaningful) && !evalState.needsClamp) {
    return { user, session: existingSession, memberships };
  }

  const includeLastActive = evalState.shouldRenew && meaningful;
  const thresholdBefore = new Date(
    now.getTime() - OPERATOR_SESSION_RENEWAL_THRESHOLD_HOURS * 3600 * 1000
  );
  const renewed = await renewOperatorSession(db, {
    sessionId,
    now,
    nextExpiresAt: includeLastActive ? evalState.nextExpiresAt : evalState.effectiveIdleExpiresAt,
    effectiveAbsoluteExpiresAt: evalState.effectiveAbsoluteExpiresAt,
    renewThresholdBefore: evalState.needsClamp ? undefined : thresholdBefore,
    includeLastActiveUpdate: includeLastActive,
  });

  if (renewed) {
    const cookieSecure =
      srv.authRuntimeConfig?.cookieSecure ??
      (Boolean(request.cookies?.[OPERATOR_COOKIE_NAME_PROD]) ||
        process.env.NODE_ENV === 'production');
    setOperatorSessionCookie(reply, rawToken, new Date(renewed.expiresAt), cookieSecure);
    return { user, session: renewed, memberships };
  }

  const stillActive = await findActiveOperatorSession(db, sessionId, now);
  if (!stillActive) {
    return sendAuthError(
      reply,
      401,
      'INVALID_SESSION',
      'Session is invalid, expired, or has been revoked.'
    );
  }
  return { user, session: stillActive, memberships };
}
