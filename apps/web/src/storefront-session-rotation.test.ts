import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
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
      orderId: 'ord_done_1',
      orderNumber: 'ORD-0001',
      studioId: 'std_alpha',
      sessionId: oldSessionId,
      idempotencyKey: 'idem_1',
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

    const rotated = await rotateCustomerSession('alpha-shop', mockFetch);

    expect(rotated.session.sessionId).toBe(newSessionId);
    expect(getStoredCustomerSession('alpha-shop')?.session.sessionId).toBe(newSessionId);
    expect(getStoredCustomerActiveOrder('alpha-shop')).toBeNull();
    expect(getStoredDraftState('alpha-shop', oldSessionId)).toBeNull();
  });
});
