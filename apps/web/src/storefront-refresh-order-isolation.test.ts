import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentPrintConfig, OrderRecord } from '@snapprint/contracts';
import {
  clearStoredCustomerActiveOrder,
  getStoredCustomerActiveOrder,
  resolveStoredCustomerActiveOrder,
  storeCustomerActiveOrder,
  storeCustomerSession,
} from './customer-client.js';
import {
  buildDraftOrderSubmission,
  clearStoredDraftState,
  getDraftCustomerInfo,
  loadDraftConfigs,
  saveDraftConfigs,
  storeDraftState,
} from './storefront-draft-storage.js';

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

function makeOrder(status: OrderRecord['status'], orderId = 'ord_1'): OrderRecord {
  const now = new Date().toISOString();
  return {
    orderId,
    orderNumber: 'ORD-0001',
    studioId: 'std_1',
    sessionId: 'sess_restored_fixture',
    idempotencyKey: 'idem_fixture_1',
    items: [
      {
        assetId: 'ast_1',
        filename: 'sheet.pdf',
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        orientation: 'portrait',
        scaling: 'fit_to_page',
        pageSelection: 'all',
        copies: 1,
        documentPageCount: 1,
        selectedPagesCount: 1,
        sheetsCount: 1,
        unitPriceMinor: 200,
        subtotalMinor: 200,
      },
    ],
    totalSheets: 1,
    totalAmountMinor: 200,
    currency: 'INR',
    status,
    paidAmountMinor: status === 'completed' ? 200 : 0,
    paymentStatus: status === 'completed' ? 'PAID' : 'UNPAID',
    events: [],
    createdAt: now,
    updatedAt: now,
  };
}

describe('Storefront Refresh & Order Isolation', () => {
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

  it('persists draft config and stable idempotencyKey across refresh until submission clears it', () => {
    const cfg: DocumentPrintConfig = {
      assetId: 'ast_draft_123456789',
      paperSize: 'A4',
      colorMode: 'color',
      sides: 'double_sided',
      orientation: 'landscape',
      scaling: 'fit_to_page',
      pageSelection: '1-2',
      copies: 3,
    };

    const second = { ...cfg, assetId: 'another_asset_123456789' };
    saveDraftConfigs('demo-shop', 'sess_alpha', [cfg, second]);
    storeDraftState('demo-shop', 'sess_alpha', {
      customerName: 'Ravi',
      customerPhone: '9876543210',
    });

    const firstAttempt = buildDraftOrderSubmission('demo-shop', 'sess_alpha', [cfg, second], {
      name: 'Ravi',
      phone: '9876543210',
    });
    const afterRefreshRetry = buildDraftOrderSubmission(
      'demo-shop',
      'sess_alpha',
      loadDraftConfigs('demo-shop', 'sess_alpha').reverse(),
      getDraftCustomerInfo('demo-shop', 'sess_alpha')
    );

    expect(afterRefreshRetry.idempotencyKey).toBe(firstAttempt.idempotencyKey);
    expect(afterRefreshRetry.items).toEqual(firstAttempt.items);

    // Modifying copies creates a new idempotency key for the new intent
    const modifiedAttempt = buildDraftOrderSubmission(
      'demo-shop',
      'sess_alpha',
      [second, { ...cfg, copies: 4 }],
      { name: 'Ravi', phone: '9876543210' }
    );
    expect(modifiedAttempt.idempotencyKey).not.toBe(firstAttempt.idempotencyKey);

    clearStoredDraftState('demo-shop', 'sess_alpha');
    expect(loadDraftConfigs('demo-shop', 'sess_alpha')).toEqual([]);
  });

  it('flags session rotation when cached or refreshed order is completed or cancelled', async () => {
    storeCustomerSession('demo-shop', {
      token: 'tok_1',
      session: {
        sessionId: 'sess_restored_fixture',
        studioId: 'std_1',
        status: 'active',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });

    // Cached submitted order stays active across refresh when server also reports submitted
    const submittedOrder = makeOrder('submitted', 'ord_open_fixture_1');
    storeCustomerActiveOrder('demo-shop', submittedOrder);
    const activeRes = await resolveStoredCustomerActiveOrder(
      'demo-shop',
      'sess_restored_fixture',
      'tok_1',
      vi.fn(async () => ({ ok: true, status: 200, json: async () => submittedOrder }) as Response)
    );
    expect(activeRes.order?.orderId).toBe('ord_open_fixture_1');
    expect(activeRes.shouldRotateSession).toBe(false);

    // Server reports completed on refresh -> clears active order and triggers session rotation
    const completedOrder = makeOrder('completed', 'ord_open_fixture_1');
    const doneRes = await resolveStoredCustomerActiveOrder(
      'demo-shop',
      'sess_restored_fixture',
      'tok_1',
      vi.fn(async () => ({ ok: true, status: 200, json: async () => completedOrder }) as Response)
    );
    expect(doneRes.order).toBeNull();
    expect(doneRes.shouldRotateSession).toBe(true);
    expect(getStoredCustomerActiveOrder('demo-shop')).toBeNull();

    // Cached cancelled order rotates immediately without needing server round-trip
    clearStoredCustomerActiveOrder('demo-shop');
    storeCustomerActiveOrder('demo-shop', makeOrder('cancelled', 'ord_canc_fixture_1'));
    const cancelRes = await resolveStoredCustomerActiveOrder(
      'demo-shop',
      'sess_restored_fixture',
      'tok_1'
    );
    expect(cancelRes.order).toBeNull();
    expect(cancelRes.shouldRotateSession).toBe(true);
  });
  it('validates restored orders and prevents one QR session from restoring another’s order', async () => {
    const order = makeOrder('submitted', 'ord_open_fixture_2');
    storeCustomerActiveOrder('demo-shop', order);
    const fetchImpl = vi.fn<typeof fetch>();
    const result = await resolveStoredCustomerActiveOrder(
      'demo-shop',
      'sess_different_fixture',
      'tok',
      fetchImpl
    );
    expect(result.order).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();

    storeCustomerActiveOrder('demo-shop', order);
    fetchImpl.mockResolvedValue(Response.json({ orderId: order.orderId, status: 'completed' }));
    const invalidResponse = await resolveStoredCustomerActiveOrder(
      'demo-shop',
      order.sessionId,
      'tok',
      fetchImpl
    );
    expect(invalidResponse.order?.status).toBe('submitted');
    expect(invalidResponse.shouldRotateSession).toBe(false);
  });
});
