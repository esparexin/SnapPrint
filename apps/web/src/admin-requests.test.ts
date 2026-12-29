import { afterEach, expect, it, vi } from 'vitest';
import { adminRequestKey, ADMIN_STALE_MS } from './admin-requests';
import { adminStudioDirectoryRequest } from './admin-studio-directory';
import { listDeletedUsers, updatePlatformStudioStatus } from './platform-admin-client';
import { browserRequests, resetAuthenticatedRequests } from './request-store';

afterEach(() => {
  resetAuthenticatedRequests();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('normalizes directory queries and isolates filtered, unfiltered, and paginated results', async () => {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const query = new URL(String(input)).searchParams;
    return Response.json({ studios: [], total: query.get('search') ? 12 : 90 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const first = adminStudioDirectoryRequest({ search: ' Alpha ', limit: 10, skip: 0 });
  const equivalent = adminStudioDirectoryRequest({ search: 'Alpha', limit: 10 });
  const second = adminStudioDirectoryRequest({ search: 'Alpha', limit: 10, skip: 10 });
  const unfiltered = adminStudioDirectoryRequest({});
  const results = await Promise.all(
    [first, equivalent, second, unfiltered].map(({ key, load }) =>
      browserRequests.read(key, load, { staleMs: ADMIN_STALE_MS })
    )
  );
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(results.map((result) => result.total)).toEqual([12, 12, 12, 90]);
});

it('loads one Deleted Users request per page and reuses a fresh previous page', async () => {
  const fetchMock = vi.fn(async () => Response.json({ users: [], total: 45 }));
  vi.stubGlobal('fetch', fetchMock);
  const load = (skip: number) =>
    browserRequests.read(
      adminRequestKey('deleted-users', '', 20, skip),
      (signal) => listDeletedUsers({ limit: 20, skip }, fetch, signal),
      { staleMs: ADMIN_STALE_MS }
    );
  await load(0);
  await Promise.all([load(20), load(20)]);
  await load(0);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('invalidates affected active reads after a studio update without loading closed reports', async () => {
  vi.useFakeTimers();
  const requests: string[] = [];
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    requests.push(`${init?.method ?? 'GET'} ${url.pathname}`);
    if (url.pathname.endsWith('/status')) {
      return Response.json({
        studio: {
          id: 'std_admin',
          slug: 'std-admin',
          name: 'Admin Studio',
          status: 'active',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      });
    }
    return Response.json({ studios: [], total: 0 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const directory = adminStudioDirectoryRequest({});
  const unsubscribe = browserRequests.subscribe(directory.key, directory.load, {}, vi.fn());
  await vi.advanceTimersByTimeAsync(0);
  await updatePlatformStudioStatus('std_admin', { status: 'active' });
  await vi.advanceTimersByTimeAsync(150);
  expect(requests).toEqual([
    'GET /admin/studios',
    'PATCH /admin/studios/std_admin/status',
    'GET /admin/studios',
  ]);
  unsubscribe();
});
