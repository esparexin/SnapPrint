import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord, QuoteResponse } from '@snapprint/contracts';
import { CustomerPaymentCard } from '../app/s/[slug]/customer-payment-card';
import { OrderStickyCtaBar } from '../app/s/[slug]/order-sticky-cta-bar';
import {
  applySlideTrackVisuals,
  calcSlideMaxDist,
  resetTrackVisuals,
} from '../components/ui/slide-to-pay-styles';
import { SlideToPay } from '../components/ui/slide-to-pay';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('SlideToPay Component', () => {
  it('renders full-width dual-direction mode with Cash, Online, and ARIA slider attributes', () => {
    const html = renderToStaticMarkup(
      React.createElement(SlideToPay, {
        amountFormatted: '₹145.00',
        enableOnline: true,
        onSelectCash: vi.fn(),
        onSelectOnline: vi.fn(),
      })
    );

    expect(html).toContain('sf-slide-track sf-slide-track--dual');
    expect(html).toContain('CASH');
    expect(html).toContain('ONLINE');
    expect(html).toContain('₹145.00');
    expect(html).toContain('role="slider"');
    expect(html).toContain('aria-valuemin="-100"');
    expect(html).toContain('aria-valuemax="100"');
    expect(html).toContain('aria-valuetext="₹145.00"');
    expect(html).toContain('Slide left for Cash or right for Online to pay ₹145.00');
    expect(html).not.toContain('💵');
    expect(html).not.toContain('💳');
  });

  it('renders full-width single-direction mode displaying "Slide to Pay ₹120.00"', () => {
    const html = renderToStaticMarkup(
      React.createElement(SlideToPay, {
        amountFormatted: '₹120.00',
        enableOnline: false,
        onSelectCash: vi.fn(),
      })
    );

    expect(html).toContain('sf-slide-track');
    expect(html).toContain('Slide to Pay ₹120.00');
    expect(html).not.toContain('ONLINE');
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('Slide right to Pay ₹120.00');
  });

  it('updates displayed payable amount dynamically and reflects loading state', () => {
    const updatedHtml = renderToStaticMarkup(
      React.createElement(SlideToPay, {
        amountFormatted: '₹240.00',
        enableOnline: false,
        loading: true,
        onSelectCash: vi.fn(),
      })
    );

    expect(updatedHtml).toContain('Preparing your order… ₹240.00');
    expect(updatedHtml).toContain('aria-busy="true"');
    expect(updatedHtml).toContain('⟳');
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

  it('renders full-width SlideToPay inside sticky bar without redundant header text', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderStickyCtaBar, {
        quote: mockQuote,
        loadingQuote: false,
        submitting: false,
        isAcceptingOrders: true,
        enableOnline: false,
        onSubmit: vi.fn(),
      })
    );

    expect(html).toContain('sf-sticky-bar');
    expect(html).toContain('Slide to Pay ₹15.00');
    expect(html).not.toContain('total sheets');
    expect(html).not.toContain('Payable');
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

  it('renders counter pickup instructions and online payment option without casual emojis', () => {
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
    expect(html).toContain('Pay Online (UPI / Card)');
    expect(html).not.toContain('💵');
    expect(html).not.toContain('⚡');
  });

  it('renders completed payment state when order is paid without casual emojis', () => {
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
    expect(html).not.toContain('Pay Online (UPI / Card)');
    expect(html).not.toContain('💳');
  });

  it('computes responsive maxDist and updates/resets visual DOM elements without React re-renders', () => {
    expect(calcSlideMaxDist(320, false)).toBe(262);
    expect(calcSlideMaxDist(600, false)).toBe(542);
    expect(calcSlideMaxDist(320, true)).toBe(134);

    const attrs = new Map<string, string>();
    const mockHandle = {
      style: { transition: '', transform: '' },
      setAttribute: (k: string, v: string) => attrs.set(k, v),
    } as unknown as HTMLButtonElement;
    const mockLeft = { style: { transition: '', opacity: '1' } } as unknown as HTMLDivElement;
    const mockRight = { style: { transition: '', opacity: '1' } } as unknown as HTMLDivElement;
    const mockSingle = { style: { transition: '', opacity: '1' } } as unknown as HTMLDivElement;

    const els = { handle: mockHandle, left: mockLeft, right: mockRight, single: mockSingle };
    applySlideTrackVisuals(els, 134, 134, true, false, false);
    expect(mockHandle.style.transform).toBe('translate3d(134px, 0, 0)');
    expect(attrs.get('aria-valuenow')).toBe('100');
    expect(mockLeft.style.opacity).toBe('0');
    expect(mockRight.style.opacity).toBe('1');

    resetTrackVisuals(els, false);
    expect(mockHandle.style.transform).toBe('translate3d(0, 0, 0)');
    expect(attrs.get('aria-valuenow')).toBe('0');
    expect(mockLeft.style.opacity).toBe('1');
    expect(mockRight.style.opacity).toBe('1');
  });

  it('renders Online Only slider and CustomerPaymentCard without counter-cash prompts', () => {
    const onlineSlider = renderToStaticMarkup(
      React.createElement(SlideToPay, {
        amountFormatted: '₹180.00',
        enableCounter: false,
        enableOnline: true,
        onSelectCash: vi.fn(),
        onSelectOnline: vi.fn(),
      })
    );
    expect(onlineSlider).toContain('Pay Online — Slide to Pay ₹180.00');
    expect(onlineSlider).not.toContain('CASH');
    expect(onlineSlider).not.toContain('Pay at Counter');

    const onlineCard = renderToStaticMarkup(
      React.createElement(CustomerPaymentCard, {
        order: {
          ...mockOrder,
          paymentStatus: 'UNPAID',
        },
        slug: 'online-shop',
        payment: {
          enableCounterPayment: false,
          enableOnlinePayment: true,
          isRazorpayConfirmed: true,
        },
        onPaymentSuccess: vi.fn(),
      })
    );
    expect(onlineCard).toContain('Pay Online Only');
    expect(onlineCard).toContain('Pay Online (UPI / Card)');
    expect(onlineCard).not.toContain('Pay at Counter (Cash or UPI)');
  });
});
