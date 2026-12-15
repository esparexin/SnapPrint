'use client';

import dynamic from 'next/dynamic';

export const OrderConfirmationView = dynamic(
  () => import('./order-confirmation-view').then((m) => m.OrderConfirmationView),
  { ssr: false }
);
