import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ensureCustomerSession,
  getStoredCustomerActiveOrder,
  getStoredCustomerSession,
  rotateCustomerSession,
  storeCustomerActiveOrder,
  storeCustomerSession,
} from './customer-client.js';
import { getStoredDraftState, storeDraftState } from './storefront-draft-storage.js';

function createSessionStorageMock() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  };
}

function sessionFixture(sessionId: string) {
  return {
    token: `token-${sessionId}`,
    session: {
      sessionId,
      studioId: 'std_alpha',
      status: 'active' as const,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7200_000).toISOString(),
    },
  };
}

describe('Storefront Session Rotation Isolation', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    (globalThis as { window?: unknown }).window = {
      sessionStorage: createSessionStorageMock(),
    };
  });

  afterEach(() => {
    (globalThis as { window?: unknown }).window = originalWindow;
    vi.restoreAllMocks();
  });

  it('clears previous session, active order, and drafts when rotating to a new session', async () => {
    const oldSessionId = 'sess_order_1_00000001';
    const newSessionId = 'sess_order_2_00000002';
    const expiresAt = new Date(Date.now() + 7200_000).toISOString();

    storeCustomerSession('alpha-shop', {
      token: 'tok_old',
      session: {
        sessionId: oldSessionId,
        studioId: 'std_alpha',
        status: 'active',
        createdAt: new Date().toISOString(),
        expiresAt,
      },
    });
    storeCustomerActiveOrder('alpha-shop', {
      orderId: 'ord_done_1234567',
      orderNumber: 'ORD-0001',
      studioId: 'std_alpha',
      sessionId: oldSessionId,
      idempotencyKey: 'idem_old_1234567',
      items: [],
      totalSheets: 1,
      totalAmountMinor: 200,
      currency: 'INR',
      status: 'completed',
      events: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    storeDraftState('alpha-shop', oldSessionId, {
      customerName: 'Old Customer',
      pendingIdempotencyKey: 'idem_old',
    });

    const mockFetch = vi.fn(
      async () =>
        ({
          ok: true,
          status: 201,
          json: async () => ({
            token: 'tok_new',
            session: {
              sessionId: newSessionId,
              studioId: 'std_alpha',
              status: 'active',
              createdAt: new Date().toISOString(),
              expiresAt,
            },
          }),
        }) as Response
    );

    expect(getStoredCustomerActiveOrder('alpha-shop')?.sessionId).toBe(oldSessionId);
    const rotated = await rotateCustomerSession('alpha-shop', mockFetch);

    expect(rotated.session.sessionId).toBe(newSessionId);
    expect(getStoredCustomerSession('alpha-shop')?.session.sessionId).toBe(newSessionId);
    expect(getStoredCustomerActiveOrder('alpha-shop')).toBeNull();
    expect(getStoredDraftState('alpha-shop', oldSessionId)).toBeNull();
  });
  it('supersedes a pending cached ensure and shares the fresh rotation with later callers', async () => {
    const old = sessionFixture('sess_existing_123456');
    const fresh = sessionFixture('sess_rotated_1234567');
    const slug = 'cached-race';
    storeCustomerSession(slug, old);
    storeDraftState(slug, old.session.sessionId, { customerName: 'Previous draft' });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json(fresh));

    const existing = Promise.allSettled([ensureCustomerSession(slug, fetchImpl)]);
    const rotations = await Promise.all([
      rotateCustomerSession(slug, fetchImpl),
      ensureCustomerSession(slug, fetchImpl),
      rotateCustomerSession(slug, fetchImpl),
    ]);

    expect(await existing).toEqual([
      expect.objectContaining({
        status: 'rejected',
        reason: expect.objectContaining({ name: 'AbortError' }),
      }),
    ]);
    expect(rotations).toEqual([fresh, fresh, fresh]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(getStoredCustomerSession(slug)).toEqual(fresh);
    expect(getStoredDraftState(slug, old.session.sessionId)).toBeNull();
  });

  it('cannot publish a late session creation response after rotation completes', async () => {
    const old = sessionFixture('sess_old_create_12345');
    const fresh = sessionFixture('sess_rotation_123456');
    const slug = 'in-flight-race';
    let finish!: (response: Response) => void;
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
      .mockResolvedValueOnce(Response.json(fresh));

    const existing = Promise.allSettled([ensureCustomerSession(slug, fetchImpl)]);
    await Promise.resolve();
    const rotation = rotateCustomerSession(slug, fetchImpl);
    const duringRotation = ensureCustomerSession(slug, fetchImpl);
    const sessions = await Promise.all([rotation, duringRotation]);
    finish(Response.json(old));
    expect(await existing).toEqual([
      expect.objectContaining({
        status: 'rejected',
        reason: expect.objectContaining({ name: 'AbortError' }),
      }),
    ]);
    expect(sessions).toEqual([fresh, fresh]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(getStoredCustomerSession(slug)).toEqual(fresh);
  });
});
