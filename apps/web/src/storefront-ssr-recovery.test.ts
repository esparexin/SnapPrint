import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CustomerStudioView } from '../app/s/[slug]/customer-studio-view';
import { CustomerApiError } from './customer-client.js';
import {
  classifyStorefrontSsrError,
  fetchPublicStudioWithRecovery,
  isTransientStorefrontError,
  resolveInitialStorefrontState,
} from './storefront-ssr-recovery.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Phase 5: Storefront SSR failure classification & transient recovery', () => {
  it('classifies 429, 5xx, 408, and network errors as transient while treating 400/404/403 as terminal', () => {
    expect(isTransientStorefrontError(429, 'RATE_LIMIT_EXCEEDED')).toBe(true);
    expect(isTransientStorefrontError(502)).toBe(true);
    expect(isTransientStorefrontError(503)).toBe(true);
    expect(isTransientStorefrontError(408)).toBe(true);
    expect(isTransientStorefrontError(0, 'NETWORK_ERROR')).toBe(true);

    expect(isTransientStorefrontError(404, 'STUDIO_NOT_FOUND')).toBe(false);
    expect(isTransientStorefrontError(400, 'INVALID_STUDIO_SLUG')).toBe(false);
    expect(isTransientStorefrontError(403, 'FORBIDDEN')).toBe(false);

    const ssr404 = classifyStorefrontSsrError(
      new CustomerApiError("Studio 'missing' was not found.", 404, 'STUDIO_NOT_FOUND')
    );
    expect(ssr404).toEqual({
      message: "Studio 'missing' was not found.",
      statusCode: 404,
      code: 'STUDIO_NOT_FOUND',
      transient: false,
    });

    const ssr429 = classifyStorefrontSsrError(
      new CustomerApiError('Rate limit exceeded', 429, 'RATE_LIMIT_EXCEEDED')
    );
    expect(ssr429.transient).toBe(true);
    expect(ssr429.statusCode).toBe(429);
  });

  it('renders Studio Not Found without client refetch on SSR 404, and Loading on transient SSR 429', () => {
    const terminalState = resolveInitialStorefrontState(
      null,
      'Studio missing',
      404,
      'STUDIO_NOT_FOUND'
    );
    expect(terminalState.loading).toBe(false);
    expect(terminalState.skipClientFetch).toBe(true);
    expect(terminalState.error?.statusCode).toBe(404);

    const transientState = resolveInitialStorefrontState(
      null,
      'Rate limit exceeded',
      429,
      'RATE_LIMIT_EXCEEDED'
    );
    expect(transientState.loading).toBe(true);
    expect(transientState.skipClientFetch).toBe(false);
    expect(transientState.error).toBeNull();

    const notFoundHtml = renderToStaticMarkup(
      React.createElement(CustomerStudioView, {
        slug: 'missing-shop',
        initialStudio: null,
        initialError: 'Studio missing',
        initialErrorStatus: 404,
        initialErrorCode: 'STUDIO_NOT_FOUND',
      })
    );
    expect(notFoundHtml).toContain('Studio Not Found');
    expect(notFoundHtml).not.toContain('Connecting to Studio');

    const recoveringHtml = renderToStaticMarkup(
      React.createElement(CustomerStudioView, {
        slug: 'busy-shop',
        initialStudio: null,
        initialError: 'Rate limit exceeded',
        initialErrorStatus: 429,
        initialErrorCode: 'RATE_LIMIT_EXCEEDED',
      })
    );
    expect(recoveringHtml).toContain('Connecting to Studio...');
    expect(recoveringHtml).not.toContain('Unable to Connect');
  });

  it('retries transient 429 and network errors up to configured bounds and stops immediately on 404 or abort', async () => {
    const validStudio = {
      id: 'std_recover_1',
      slug: 'recover-shop',
      name: 'Recover Print Shop',
      status: 'active',
      currency: 'INR',
    };

    // 1. Recovers after transient 429 then network error
    const recoveringFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ code: 'RATE_LIMIT_EXCEEDED', message: 'Rate limited' }),
      })
      .mockRejectedValueOnce(new Error('socket reset'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => validStudio,
      });

    const recovered = await fetchPublicStudioWithRecovery(
      'recover-shop',
      recoveringFetch as unknown as typeof fetch,
      undefined,
      [0, 0]
    );
    expect(recovered.id).toBe('std_recover_1');
    expect(recoveringFetch).toHaveBeenCalledTimes(3);

    // 2. Terminal 404 is not retried
    const notFoundFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ code: 'STUDIO_NOT_FOUND', message: 'Not found' }),
    });
    await expect(
      fetchPublicStudioWithRecovery(
        'missing-shop',
        notFoundFetch as unknown as typeof fetch,
        undefined,
        [0, 0]
      )
    ).rejects.toMatchObject({ statusCode: 404, code: 'STUDIO_NOT_FOUND' });
    expect(notFoundFetch).toHaveBeenCalledTimes(1);

    // 3. Exhausts bounded retries on persistent 429
    const rateLimitedFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ code: 'RATE_LIMIT_EXCEEDED', message: 'Still limited' }),
    });
    await expect(
      fetchPublicStudioWithRecovery(
        'busy-shop',
        rateLimitedFetch as unknown as typeof fetch,
        undefined,
        [0, 0]
      )
    ).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMIT_EXCEEDED' });
    expect(rateLimitedFetch).toHaveBeenCalledTimes(3);

    // 4. Aborts pending retry wait cleanly without issuing extra requests
    const controller = new AbortController();
    const abortingFetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({ code: 'SERVICE_UNAVAILABLE', message: 'Unavailable' }),
    });
    const pending = fetchPublicStudioWithRecovery(
      'abort-shop',
      abortingFetch as unknown as typeof fetch,
      controller.signal,
      [500, 500]
    );
    setTimeout(() => controller.abort(), 10);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(abortingFetch).toHaveBeenCalledTimes(1);
  });
});
