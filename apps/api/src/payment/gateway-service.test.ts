import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config.js';
import {
  createPaymentGatewayService,
  MockPaymentGatewayService,
  RazorpayGatewayService,
} from './gateway-service.js';

describe('Payment Gateway Service Factory & Implementation', () => {
  it('instantiates MockPaymentGatewayService in development when keys are omitted', () => {
    const config = loadConfig({ NODE_ENV: 'development' });
    const gateway = createPaymentGatewayService(config);
    expect(gateway).toBeInstanceOf(MockPaymentGatewayService);
    expect(gateway.getKeyId()).toBe('rzp_test_mock_key_id');
  });

  it('instantiates RazorpayGatewayService when credentials are provided', () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      RAZORPAY_KEY_ID: 'rzp_live_testkey12345678',
      RAZORPAY_KEY_SECRET: 'testsecret12345678',
      RAZORPAY_WEBHOOK_SECRET: 'testwebhooksecret',
    });
    const gateway = createPaymentGatewayService(config);
    expect(gateway).toBeInstanceOf(RazorpayGatewayService);
    expect(gateway.getKeyId()).toBe('rzp_live_testkey12345678');
  });

  it('strictly throws in production when Razorpay credentials are missing', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb://localhost:27017',
      SESSION_SECRET: 'production-secret-session-key-must-be-32-chars-long!',
      COOKIE_SECRET: 'production-secret-cookie-key-must-be-32-chars-long!',
    });
    expect(() => createPaymentGatewayService(config)).toThrow(
      'Razorpay configuration missing in production: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured.'
    );
  });

  it('MockPaymentGatewayService generates mock refunds cleanly', async () => {
    const mock = new MockPaymentGatewayService();
    const refund = await mock.refundPayment({
      paymentId: 'pay_test_123',
      amountMinor: 4000,
      notes: { orderId: 'ord_123', reason: 'order_cancelled' },
    });
    expect(refund.refundId).toContain('rfnd_mock_');
    expect(refund.paymentId).toBe('pay_test_123');
    expect(refund.amountMinor).toBe(4000);
    expect(refund.status).toBe('processed');
  });

  it('RazorpayGatewayService executes refund in test mode with mock fallback', async () => {
    const rzp = new RazorpayGatewayService('rzp_test_sample', 'sample_secret');
    const refund = await rzp.refundPayment({
      paymentId: 'pay_test_456',
      amountMinor: 2500,
      notes: { orderId: 'ord_456' },
    });
    expect(refund.refundId).toBeDefined();
    expect(refund.amountMinor).toBe(2500);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('RazorpayGatewayService.fetchGatewayOrderPayments detects captured payments', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          { id: 'pay_captured_999', status: 'captured', captured: true, created_at: 1700000000 },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const rzp = new RazorpayGatewayService('rzp_live_key', 'live_secret');
    const result = await rzp.fetchGatewayOrderPayments('order_live_123');
    expect(result.captured).toBe(true);
    expect(result.gatewayPaymentId).toBe('pay_captured_999');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.razorpay.com/v1/orders/order_live_123/payments',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('MockPaymentGatewayService.fetchGatewayOrderPayments returns non-captured by default', async () => {
    const mock = new MockPaymentGatewayService();
    const pending = await mock.fetchGatewayOrderPayments('order_mock_abc');
    expect(pending.captured).toBe(false);
    const captured = await mock.fetchGatewayOrderPayments('order_mock_captured_xyz123');
    expect(captured.captured).toBe(true);
    expect(captured.gatewayPaymentId).toBe('pay_mock_xyz123');
  });
});
