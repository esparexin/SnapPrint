import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from '@snapprint/contracts';
import {
  ApiClientError,
  getApiBaseUrl,
  requestApiBlob,
  requestApiJson,
  requestApiVoid,
} from './api-client.js';

describe('Shared Frontend API Transport (api-client)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('resolves localhost/127.0.0.1 in browser and NEXT_PUBLIC_API_URL in non-local envs', () => {
    vi.stubGlobal('window', { location: { hostname: 'localhost' } });
    expect(getApiBaseUrl()).toBe('http://localhost:3001');

    vi.stubGlobal('window', { location: { hostname: '127.0.0.1' } });
    expect(getApiBaseUrl()).toBe('http://127.0.0.1:3001');

    vi.stubGlobal('window', { location: { hostname: 'app.example.com' } });
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.com/');
    expect(getApiBaseUrl()).toBe('https://api.example.com');
  });

  it('rejects missing or loopback NEXT_PUBLIC_API_URL in non-local browsers and production SSR', () => {
    vi.stubGlobal('window', { location: { hostname: 'snap.palnadu.dev' } });
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    expect(() => getApiBaseUrl()).toThrowError(
      expect.objectContaining({ code: 'API_URL_NOT_CONFIGURED' })
    );

    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3001');
    expect(() => getApiBaseUrl()).toThrowError(
      expect.objectContaining({ code: 'API_URL_NOT_CONFIGURED' })
    );

    vi.unstubAllGlobals();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://127.0.0.1:3001');
    expect(() => getApiBaseUrl()).toThrowError(
      expect.objectContaining({ code: 'API_URL_NOT_CONFIGURED' })
    );
  });

  it('rejects malformed URLs, unsupported protocols, and loopback/unspecified IPv4 variants in non-local envs', () => {
    vi.stubGlobal('window', { location: { hostname: 'snap.palnadu.dev' } });
    for (const invalid of [
      '   ',
      'not-a-url',
      'ftp://api.example.com',
      'javascript:alert(1)',
      'http://127.0.0.2:3001',
      'http://0.0.0.0:3001',
      'http://sub.localhost:3001',
    ]) {
      vi.stubEnv('NEXT_PUBLIC_API_URL', invalid);
      expect(() => getApiBaseUrl()).toThrowError(
        expect.objectContaining({ code: 'API_URL_NOT_CONFIGURED' })
      );
    }
  });

  it('serializes JSON payloads, parses responses with optional Zod schemas, and maps errors via factory', async () => {
    const schema = z.object({ id: z.string() });
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'item_1' }),
    });

    const ok = await requestApiJson('/items', {
      method: 'POST',
      json: { name: 'A4' },
      credentials: 'include',
      fetchImpl: mockFetch as unknown as typeof fetch,
      schema,
    });
    expect(ok).toEqual({ id: 'item_1' });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/items'),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({ name: 'A4' }),
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Accept: 'application/json',
        }),
      })
    );

    class DomainError extends ApiClientError {}
    const failFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        message: 'Bad input',
        code: 'INVALID_INPUT',
        errors: ['field'],
        issues: [{ path: ['phone'], message: 'Invalid phone', code: 'custom' }],
      }),
    });

    await expect(
      requestApiJson('/items', {
        fetchImpl: failFetch as unknown as typeof fetch,
        createError: (m, s, c, e, i) => new DomainError(m, s, c, e, i),
      })
    ).rejects.toMatchObject({
      message: 'Bad input',
      statusCode: 422,
      code: 'INVALID_INPUT',
      errors: ['field'],
      issues: [{ path: ['phone'], message: 'Invalid phone', code: 'custom' }],
    });
  });

  it('supports empty responses, blob downloads, and AbortError handling', async () => {
    const voidFetch = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    await expect(
      requestApiVoid('/items/1', {
        method: 'DELETE',
        fetchImpl: voidFetch as unknown as typeof fetch,
      })
    ).resolves.toBeUndefined();

    const sampleBlob = new Blob(['pdf'], { type: 'application/pdf' });
    const blobFetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/pdf' }),
      blob: async () => sampleBlob,
    });
    const res = await requestApiBlob('/docs/1', {
      fetchImpl: blobFetch as unknown as typeof fetch,
    });
    expect(res).toEqual({ blob: sampleBlob, mimeType: 'application/pdf' });

    const abortFetch = vi.fn().mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    await expect(
      requestApiJson('/quote', {
        rethrowAbort: true,
        fetchImpl: abortFetch as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });

    await expect(
      requestApiJson('/upload', {
        onAbortError: () => new ApiClientError('Upload cancelled', 0, 'UPLOAD_ABORTED'),
        fetchImpl: abortFetch as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({ code: 'UPLOAD_ABORTED' });
  });

  it('invokes fetch without binding `this` to the internal spec object (prevents browser Illegal invocation)', async () => {
    function strictWindowFetch(this: unknown) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      } as Response);
    }

    await expect(
      requestApiJson('/auth/me', { fetchImpl: strictWindowFetch as unknown as typeof fetch })
    ).resolves.toEqual({ ok: true });
    await expect(
      requestApiVoid('/auth/logout', {
        method: 'POST',
        fetchImpl: strictWindowFetch as unknown as typeof fetch,
      })
    ).resolves.toBeUndefined();
  });

  it('safely falls back when error payload does not match StandardApiErrorResponseSchema', async () => {
    const malformedErrFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({ message: 123, code: 456, errors: 'not-an-array' }),
    });

    await expect(
      requestApiJson('/auth/me', {
        fetchImpl: malformedErrFetch as unknown as typeof fetch,
        fallbackMessage: 'Gateway failure',
        defaultErrorCode: 'GATEWAY_ERROR',
      })
    ).rejects.toMatchObject({
      message: 'Gateway failure',
      statusCode: 502,
      code: 'GATEWAY_ERROR',
      errors: undefined,
    });
  });

  it('maps response schema contract mismatches to clean error messages while keeping issue diagnostics', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const schema = z.object({ printers: z.array(z.object({ size: z.enum(['A4', 'LEGAL']) })) });
    const badFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ printers: [{ size: 'legal' }] }),
    });

    await expect(
      requestApiJson('/studios/s1/printers', {
        fetchImpl: badFetch as unknown as typeof fetch,
        schema,
      })
    ).rejects.toMatchObject({
      code: 'RESPONSE_CONTRACT_ERROR',
      statusCode: 0,
      message: 'Server returned data in an unexpected format. Please refresh and try again.',
      errors: [expect.stringContaining('printers.0.size:')],
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('omits Content-Type application/json when body is empty so Fastify accepts bodyless POST/DELETE', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true }),
    });

    await requestApiJson('/studios/s1/subscription/trial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const [, init] = mockFetch.mock.calls[0];
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
    expect(init.body).toBeUndefined();
  });
});
