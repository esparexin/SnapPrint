'use client';

import { useEffect, useRef, useState } from 'react';
import type { OrderRecord } from '@snapprint/contracts';
import * as customerStore from '../../../src/customer-client';

export function useActiveCustomerOrder(params: {
  slug: string;
  sessionId: string;
  token: string;
  isNewSession: boolean;
  onRotateSession?: () => Promise<unknown> | void;
}) {
  const { slug, sessionId, token, isNewSession, onRotateSession } = params;
  const [submittedOrder, setSubmittedOrder] = useState<OrderRecord | null>(null);
  const [submittedMethod, setSubmittedMethod] = useState<'cash' | 'online'>('cash');
  const rotateRef = useRef(onRotateSession);
  rotateRef.current = onRotateSession;

  useEffect(() => {
    let cancelled = false;
    if (isNewSession) {
      customerStore.clearStoredCustomerActiveOrder(slug);
      setSubmittedOrder(null);
      return () => {
        cancelled = true;
      };
    }

    const cached = customerStore.getStoredCustomerActiveOrder(slug);
    if (cached && (cached.status === 'completed' || cached.status === 'cancelled')) {
      customerStore.clearStoredCustomerActiveOrder(slug);
      setSubmittedOrder(null);
      rotateRef.current?.();
      return () => {
        cancelled = true;
      };
    }

    if (cached) setSubmittedOrder(cached);
    customerStore
      .resolveStoredCustomerActiveOrder(slug, sessionId, token)
      .then((result) => {
        if (cancelled) return;
        setSubmittedOrder(result.order);
        if (result.shouldRotateSession) {
          rotateRef.current?.();
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [slug, sessionId, token, isNewSession]);

  return {
    submittedOrder,
    setSubmittedOrder,
    submittedMethod,
    setSubmittedMethod,
  };
}
