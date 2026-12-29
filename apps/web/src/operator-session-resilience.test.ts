import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError, fetchCurrentUser } from './auth-client.js';

describe('Operator Session Network Resilience & Auth Guards (Issue #199)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('distinguishes 401 unauthenticated from network errors, 5xx outages, and 403 authorization errors', async () => {
    const mock401 = async () =>
      new Response(JSON.stringify({ code: 'INVALID_SESSION' }), { status: 401 });
    expect(await fetchCurrentUser(mock401 as unknown as typeof fetch)).toBeNull();

    const mock503 = async () =>
      new Response(JSON.stringify({ message: 'Service Unavailable' }), { status: 503 });
    await expect(fetchCurrentUser(mock503 as unknown as typeof fetch)).rejects.toMatchObject({
      name: 'AuthApiError',
      statusCode: 503,
    });

    const mockNetwork = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(fetchCurrentUser(mockNetwork as unknown as typeof fetch)).rejects.toThrow(
      AuthApiError
    );

    const mock403 = async () =>
      new Response(JSON.stringify({ code: 'FORBIDDEN', message: 'Denied' }), { status: 403 });
    await expect(fetchCurrentUser(mock403 as unknown as typeof fetch)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('OperatorPortal, AdminPage, and OperatorPage render retry UI on sessionError instead of forcing OTP login or access-denied', () => {
    const hookSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/hooks/use-operator-session.ts'),
      'utf8'
    );
    expect(hookSrc).toContain('sessionError');
    expect(hookSrc).toContain('retrySessionCheck');
    expect(hookSrc).toContain('setSessionError');

    const portalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/components/operator-portal.tsx'),
      'utf8'
    );
    const errIdx = portalSrc.indexOf('if (!auth && sessionError)');
    const authIdx = portalSrc.indexOf('if (!auth) {');
    expect(errIdx).toBeGreaterThan(0);
    expect(authIdx).toBeGreaterThan(errIdx);
    expect(portalSrc).toContain('Retry Connection');

    const adminPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/admin/page.tsx'),
      'utf8'
    );
    expect(adminPageSrc).toContain('sessionError');
    expect(adminPageSrc).toContain('Retry Connection');

    const operatorPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/web/app/operator/page.tsx'),
      'utf8'
    );
    expect(operatorPageSrc).toContain('sessionError');
    expect(operatorPageSrc).toContain('Retry Connection');
  });

  it('notifies operator session-expired listeners on authenticated 401 outside auth endpoints', async () => {
    const { requestApiJson } = await import('./api-client.js');
    const { subscribeOperatorSessionExpired } = await import('./request-environment.js');
    const listener = vi.fn();
    const unsubscribe = subscribeOperatorSessionExpired(listener);
    try {
      const expiredFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ code: 'SESSION_EXPIRED', message: 'Session expired' }),
      });
      await expect(
        requestApiJson('/studios/std_1/orders', {
          credentials: 'include',
          fetchImpl: expiredFetch as unknown as typeof fetch,
        })
      ).rejects.toMatchObject({ statusCode: 401 });
      expect(listener).toHaveBeenCalledTimes(1);

      await expect(
        requestApiJson('/auth/me', {
          credentials: 'include',
          fetchImpl: expiredFetch as unknown as typeof fetch,
        })
      ).rejects.toMatchObject({ statusCode: 401 });
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });
});
