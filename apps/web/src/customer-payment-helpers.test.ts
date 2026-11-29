import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderRecord, PaymentInitiateResponse, PaymentRecord } from '@snapprint/contracts';
import {
  RazorpayOptions,
  RazorpayResponse,
  triggerOnlineCheckout,
} from '../app/s/[slug]/customer-payment-helpers';
import * as paymentClient from './payment-client';
import * as subscriptionClient from './subscription-client';

const mockOrder: OrderRecord = {
  orderId: 'ord_123',
  orderNumber: 'ORD-001',
  studioId: 'std_test',
  sessionId: 'ses_123',
  idempotencyKey: 'idem_123',
  currency: 'INR',
  totalSheets: 1,
  customerName: 'Kalyan',
  customerPhone: '9876543210',
  totalAmountMinor: 15000,
  paidAmountMinor: 0,
  paymentStatus: 'UNPAID',
  status: 'submitted',
  items: [],
  events: [],
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

const mockInitiateResponse: PaymentInitiateResponse = {
  paymentId: 'pay_rec_123',
  orderId: 'ord_123',
  gatewayOrderId: 'order_rzp_123',
  amountMinor: 15000,
  currency: 'INR',
  keyId: 'rzp_test_key123',
  customerName: 'Kalyan',
  customerPhone: '9876543210',
};

const mockPaymentSuccess: PaymentRecord = {
  paymentId: 'pay_rec_123',
  orderId: 'ord_123',
  studioId: 'std_test',
  amountMinor: 15000,
  currency: 'INR',
  method: 'razorpay',
  status: 'SUCCEEDED',
  gatewayOrderId: 'order_rzp_123',
  gatewayPaymentId: 'pay_xyz',
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

describe('Storefront triggerOnlineCheckout & Razorpay SDK Lifecycle', () => {
  let mockWindow: Record<string, unknown>;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockWindow = {};
    vi.stubGlobal('window', mockWindow);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('attempts to load the Razorpay checkout script if not present on window', async () => {
    const loadScriptSpy = vi
      .spyOn(subscriptionClient, 'loadRazorpayCheckoutScript')
      .mockImplementation(async () => {
        mockWindow.Razorpay = vi.fn().mockImplementation(() => ({
          open: vi.fn(),
        }));
        return true;
      });

    vi.spyOn(paymentClient, 'initiateOnlinePayment').mockResolvedValue(mockInitiateResponse);

    await triggerOnlineCheckout({
      slug: 'test-studio',
      order: mockOrder,
      onSuccess: vi.fn(),
      onDismiss: vi.fn(),
    });

    expect(loadScriptSpy).toHaveBeenCalledTimes(1);
  });

  it('initializes Razorpay with initiate response details and opens modal', async () => {
    const mockOpen = vi.fn();
    const mockRazorpayConstructor = vi.fn().mockImplementation((options: RazorpayOptions) => ({
      options,
      open: mockOpen,
    }));

    mockWindow.Razorpay = mockRazorpayConstructor;

    vi.spyOn(paymentClient, 'initiateOnlinePayment').mockResolvedValue(mockInitiateResponse);

    await triggerOnlineCheckout({
      slug: 'test-studio',
      order: mockOrder,
      studioName: 'Test Studio Name',
      onSuccess: vi.fn(),
      onDismiss: vi.fn(),
    });

    expect(mockRazorpayConstructor).toHaveBeenCalledTimes(1);
    const passedOptions = mockRazorpayConstructor.mock.calls[0][0] as RazorpayOptions;
    expect(passedOptions.key).toBe('rzp_test_key123');
    expect(passedOptions.amount).toBe(15000);
    expect(passedOptions.order_id).toBe('order_rzp_123');
    expect(passedOptions.name).toBe('Test Studio Name');
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  it('calls verifyOnlinePayment on successful payment response and invokes onSuccess', async () => {
    let capturedHandler: ((response: RazorpayResponse) => Promise<void>) | null = null;
    const mockRazorpayConstructor = vi.fn().mockImplementation((options: RazorpayOptions) => {
      capturedHandler = options.handler;
      return { open: vi.fn() };
    });

    mockWindow.Razorpay = mockRazorpayConstructor;

    vi.spyOn(paymentClient, 'initiateOnlinePayment').mockResolvedValue(mockInitiateResponse);
    const verifySpy = vi
      .spyOn(paymentClient, 'verifyOnlinePayment')
      .mockResolvedValue(mockPaymentSuccess);

    const onSuccess = vi.fn();

    await triggerOnlineCheckout({
      slug: 'test-studio',
      order: mockOrder,
      sessionToken: 'tok_123',
      onSuccess,
      onDismiss: vi.fn(),
    });

    expect(capturedHandler).not.toBeNull();
    if (capturedHandler) {
      await (capturedHandler as (response: RazorpayResponse) => Promise<void>)({
        razorpay_payment_id: 'pay_xyz',
        razorpay_order_id: 'order_rzp_123',
        razorpay_signature: 'sig_valid',
      });
    }

    expect(verifySpy).toHaveBeenCalledWith(
      'test-studio',
      'ord_123',
      {
        paymentId: 'pay_rec_123',
        gatewayOrderId: 'order_rzp_123',
        gatewayPaymentId: 'pay_xyz',
        gatewaySignature: 'sig_valid',
      },
      'tok_123'
    );
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('falls back to mock payment verification in non-production environments when Razorpay is unavailable', async () => {
    vi.spyOn(subscriptionClient, 'loadRazorpayCheckoutScript').mockResolvedValue(false);
    vi.spyOn(paymentClient, 'initiateOnlinePayment').mockResolvedValue(mockInitiateResponse);
    const verifySpy = vi
      .spyOn(paymentClient, 'verifyOnlinePayment')
      .mockResolvedValue(mockPaymentSuccess);

    const onSuccess = vi.fn();

    await triggerOnlineCheckout({
      slug: 'test-studio',
      order: mockOrder,
      onSuccess,
      onDismiss: vi.fn(),
    });

    expect(verifySpy).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('throws an error in production environment when Razorpay is unavailable', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    vi.spyOn(subscriptionClient, 'loadRazorpayCheckoutScript').mockResolvedValue(false);
    vi.spyOn(paymentClient, 'initiateOnlinePayment').mockResolvedValue(mockInitiateResponse);

    await expect(
      triggerOnlineCheckout({
        slug: 'test-studio',
        order: mockOrder,
        onSuccess: vi.fn(),
        onDismiss: vi.fn(),
      })
    ).rejects.toThrow('Payment gateway SDK is not loaded. Please refresh the page and try again.');
  });
});
