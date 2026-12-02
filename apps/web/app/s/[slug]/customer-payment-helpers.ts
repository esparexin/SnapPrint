import { OrderRecord } from '@snapprint/contracts';
import { initiateOnlinePayment, verifyOnlinePayment } from '../../../src/payment-client';
import { loadRazorpayCheckoutScript } from '../../../src/subscription-client';

export interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string; contact?: string };
  theme?: { color?: string };
  handler: (response: RazorpayResponse) => Promise<void>;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

export interface OnlineCheckoutParams {
  slug: string;
  order: OrderRecord;
  sessionToken?: string;
  studioName?: string;
  onSuccess: () => void;
  onDismiss: () => void;
  onError?: (message: string) => void;
}

export async function triggerOnlineCheckout({
  slug,
  order,
  sessionToken,
  studioName,
  onSuccess,
  onDismiss,
  onError,
}: OnlineCheckoutParams): Promise<void> {
  const init = await initiateOnlinePayment(slug, order.orderId, sessionToken);

  if (typeof window !== 'undefined' && !window.Razorpay) {
    await loadRazorpayCheckoutScript();
  }

  if (typeof window !== 'undefined' && window.Razorpay) {
    const rzp = new window.Razorpay({
      key: init.keyId,
      amount: init.amountMinor,
      currency: init.currency,
      name: studioName || 'SnapPrint Xerox & Print',
      description: `Order ${order.orderNumber}`,
      order_id: init.gatewayOrderId,
      prefill: { name: init.customerName || '', contact: init.customerPhone || '' },
      theme: { color: '#0284c7' },
      modal: { ondismiss: onDismiss },
      handler: async (response: RazorpayResponse) => {
        try {
          const verified = await verifyOnlinePayment(
            slug,
            order.orderId,
            {
              paymentId: init.paymentId,
              gatewayOrderId: response.razorpay_order_id,
              gatewayPaymentId: response.razorpay_payment_id,
              gatewaySignature: response.razorpay_signature,
            },
            sessionToken
          );
          if (verified.status === 'SUCCEEDED') {
            onSuccess();
          } else {
            onError?.('Payment verification did not succeed. Please retry or check status.');
          }
        } catch (err) {
          onError?.(err instanceof Error ? err.message : 'Payment verification failed.');
        }
      },
    });
    rzp.open();
    return;
  }

  if (process.env.NODE_ENV !== 'production') {
    const verified = await verifyOnlinePayment(
      slug,
      order.orderId,
      {
        paymentId: init.paymentId,
        gatewayOrderId: init.gatewayOrderId,
        gatewayPaymentId: `pay_mock_${Date.now()}`,
        gatewaySignature: 'mock_valid_signature',
      },
      sessionToken
    );
    if (verified.status === 'SUCCEEDED') onSuccess();
    return;
  }

  throw new Error('Payment gateway SDK is not loaded. Please refresh the page and try again.');
}
