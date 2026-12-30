import { afterEach, expect, it, vi } from 'vitest';
import {
  adminRequestKey,
  ADMIN_REFERENCE_STALE_MS,
  ADMIN_RETAIN_MS,
  ADMIN_STALE_MS,
} from './admin-requests';
import { adminStudioDirectoryRequest, adminStudioOptionsRequest } from './admin-studio-directory';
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

it('normalizes studio-options queries with search/skip and reuses retained tab cache across revisits', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const search = url.searchParams.get('search') ?? '';
    const skip = Number(url.searchParams.get('skip') ?? 0);
    return Response.json({
      studios: search
        ? [
            {
              id: 'std_999',
              slug: 'zeta-print',
              name: 'Zeta Print',
              status: 'active',
              printerCount: 1,
            },
          ]
        : [
            {
              id: `std_${skip}`,
              slug: `shop-${skip}`,
              name: `Shop ${skip}`,
              status: 'active',
              printerCount: 0,
            },
          ],
      total: search ? 1 : 300,
    });
  });
  vi.stubGlobal('fetch', fetchMock);

  const page1 = adminStudioOptionsRequest({ limit: 250, skip: 0 });
  const page2 = adminStudioOptionsRequest({ limit: 250, skip: 250 });
  const searched = adminStudioOptionsRequest({ search: ' Zeta ', limit: 250, skip: 0 });
  const equivalentSearch = adminStudioOptionsRequest({ search: 'Zeta', limit: 250 });

  const unsub1 = browserRequests.subscribe(
    page1.key,
    page1.load,
    {
      staleMs: ADMIN_REFERENCE_STALE_MS,
      retainMs: ADMIN_RETAIN_MS,
    },
    vi.fn()
  );
  await vi.advanceTimersByTimeAsync(0);
  unsub1();

  // Revisiting tab within retainMs + staleMs uses cache with 0 extra fetches
  await vi.advanceTimersByTimeAsync(ADMIN_REFERENCE_STALE_MS - 5_000);
  const res1 = await browserRequests.read(page1.key, page1.load, {
    staleMs: ADMIN_REFERENCE_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
  });
  const res2 = await browserRequests.read(page2.key, page2.load, {
    staleMs: ADMIN_REFERENCE_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
  });
  const [s1, s2] = await Promise.all([
    browserRequests.read(searched.key, searched.load, { staleMs: ADMIN_REFERENCE_STALE_MS }),
    browserRequests.read(equivalentSearch.key, equivalentSearch.load, {
      staleMs: ADMIN_REFERENCE_STALE_MS,
    }),
  ]);

  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(res1.total).toBe(300);
  expect(res2.studios[0]?.id).toBe('std_250');
  expect(s1.studios[0]?.slug).toBe('zeta-print');
  expect(s2.studios[0]?.slug).toBe('zeta-print');
});
