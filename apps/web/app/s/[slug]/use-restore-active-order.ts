'use client';

import { useEffect } from 'react';
import { OrderRecord } from '@snapprint/contracts';
import * as customerStore from '../../../src/customer-client';

export function useRestoreActiveOrder(
  slug: string,
  sessionId: string,
  token: string,
  isNewSession: boolean,
  setSubmittedOrder: (order: OrderRecord | null) => void
) {
  useEffect(() => {
    if (isNewSession) {
      customerStore.clearStoredCustomerActiveOrder(slug);
      setSubmittedOrder(null);
      return;
    }
    const ord = customerStore.getStoredCustomerActiveOrder(slug);
    if (ord && ord.status !== 'completed' && ord.status !== 'cancelled') setSubmittedOrder(ord);
    customerStore.getValidStoredCustomerActiveOrder(slug, sessionId, token).then(setSubmittedOrder);
  }, [slug, sessionId, token, isNewSession, setSubmittedOrder]);
}
