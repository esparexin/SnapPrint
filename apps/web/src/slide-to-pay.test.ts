import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord, QuoteResponse } from '@snapprint/contracts';
import { CustomerPaymentCard } from '../app/s/[slug]/customer-payment-card';
import { OrderStickyCtaBar } from '../app/s/[slug]/order-sticky-cta-bar';
import { SlideToPay } from '../components/ui/slide-to-pay';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('SlideToPay Component', () => {
  it('renders dual-direction mode with Cash and Online labels and amounts', () => {
    const html = renderToStaticMarkup(
      React.createElement(SlideToPay, {
        amountFormatted: '₹145.00',
        enableOnline: true,
        onSelectCash: vi.fn(),
        onSelectOnline: vi.fn(),
      })
    );

    expect(html).toContain('CASH');
    expect(html).toContain('ONLINE');
    expect(html).toContain('₹145.00');
    expect(html).toContain('role="slider"');
    expect(html).toContain('Slide left for Cash, right for Online');
  });

  it('renders single-direction Cash mode when Online is disabled', () => {
    const html = renderToStaticMarkup(
      React.createElement(SlideToPay, {
        amountFormatted: '₹145.00',
        enableOnline: false,
        onSelectCash: vi.fn(),
      })
    );

    expect(html).toContain('SLIDE TO CONFIRM CASH AT COUNTER · ₹145.00');
    expect(html).not.toContain('ONLINE');
    expect(html).toContain('Slide right for Cash');
  });

  it('renders loading state on the draggable handle', () => {
    const html = renderToStaticMarkup(
      React.createElement(SlideToPay, {
        amountFormatted: '₹145.00',
        loading: true,
        onSelectCash: vi.fn(),
      })
    );

    expect(html).toContain('⟳');
  });
});

describe('OrderStickyCtaBar Integration', () => {
  const mockQuote: QuoteResponse = {
    totalSheets: 3,
    totalAmountMinor: 1500,
    currency: 'INR',
    items: [],
    calculatedAt: new Date().toISOString(),
  };

  it('renders SlideToPay inside sticky bar with formatted amount and sheets count', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderStickyCtaBar, {
        quote: mockQuote,
        loadingQuote: false,
        submitting: false,
        isAcceptingOrders: true,
        enableOnline: true,
        onSubmit: vi.fn(),
      })
    );

    expect(html).toContain('₹15.00');
    expect(html).toContain('3 total sheets');
    expect(html).toContain('CASH');
    expect(html).toContain('ONLINE');
  });

  it('renders Printer Offline button when shop cannot accept orders', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderStickyCtaBar, {
        quote: mockQuote,
        loadingQuote: false,
        submitting: false,
        isAcceptingOrders: false,
        enableOnline: true,
        onSubmit: vi.fn(),
      })
    );

    expect(html).toContain('Printer Offline');
    expect(html).not.toContain('role="slider"');
  });
});

describe('CustomerPaymentCard Component', () => {
  const mockOrder: OrderRecord = {
    orderId: 'ord_test_slide',
    orderNumber: 'ORD-9999',
    studioId: 'std_test',
    sessionId: 'ses_test',
    idempotencyKey: 'idem_test',
    currency: 'INR',
    status: 'submitted',
    paymentStatus: 'UNPAID',
    totalAmountMinor: 14500,
    totalSheets: 2,
    items: [],
    events: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  it('renders counter pickup instructions and online payment option', () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerPaymentCard, {
        order: mockOrder,
        slug: 'test-studio',
        payment: {
          enableCounterPayment: true,
          enableOnlinePayment: true,
          isRazorpayConfirmed: true,
        },
        onPaymentSuccess: vi.fn(),
      })
    );

    expect(html).toContain('Pay at Counter (Cash or UPI)');
    expect(html).toContain('ORD-9999');
    expect(html).toContain('Pay Online on Phone');
  });

  it('renders completed payment state when order is paid', () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerPaymentCard, {
        order: { ...mockOrder, paymentStatus: 'PAID', paidAmountMinor: 14500 },
        slug: 'test-studio',
        payment: {
          enableCounterPayment: true,
          enableOnlinePayment: true,
          isRazorpayConfirmed: true,
        },
        onPaymentSuccess: vi.fn(),
      })
    );

    expect(html).toContain('Payment Completed (PAID)');
    expect(html).toContain('PAID');
    expect(html).not.toContain('Pay Online on Phone');
  });
});
