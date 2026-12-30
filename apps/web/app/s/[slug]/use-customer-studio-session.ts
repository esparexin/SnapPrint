'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CustomerSessionResponse, PublicStudio } from '@snapprint/contracts';
import {
  CustomerApiError,
  ensureCustomerSession,
  getStoredCustomerSession,
  rotateCustomerSession,
} from '../../../src/customer-client';
import { customerRequestScope } from '../../../src/customer-requests';
import { browserRequests } from '../../../src/request-store';
import {
  fetchPublicStudioWithRecovery,
  isTransientStorefrontError,
  resolveInitialStorefrontState,
} from '../../../src/storefront-ssr-recovery';

export function useCustomerStudioSession(
  slug: string,
  initialStudio: PublicStudio | null = null,
  initialError: string | null = null,
  initialErrorStatus?: number,
  initialErrorCode?: string
) {
  const initialState = resolveInitialStorefrontState(
    initialStudio,
    initialError,
    initialErrorStatus,
    initialErrorCode
  );
  const [studio, setStudio] = useState<PublicStudio | null>(initialStudio);
  const [session, setSession] = useState<CustomerSessionResponse | null>(null);
  const [isNewSession, setIsNewSession] = useState(false);
  const [loading, setLoading] = useState(initialState.loading);
  const [error, setError] = useState<CustomerApiError | null>(initialState.error);
  const mountedRef = useRef(true);
  const epochRef = useRef(0);
  const inFlightRef = useRef(false);

  const loadStudio = useCallback(
    async (forceRefresh = false) => {
      if (inFlightRef.current) return;
      const seq = ++epochRef.current;
      const cached = getStoredCustomerSession(slug);
      if (cached && mountedRef.current && seq === epochRef.current) {
        setSession(cached);
        setIsNewSession(false);
      }

      if (initialStudio && !forceRefresh) {
        if (initialStudio.status === 'active' && !cached) {
          try {
            const fresh = await ensureCustomerSession(slug);
            if (mountedRef.current && seq === epochRef.current) {
              setSession(fresh);
              setIsNewSession(true);
            }
          } catch (err) {
            const msg = 'Unable to start customer session. Please refresh.';
            if (mountedRef.current && seq === epochRef.current)
              setError(err instanceof CustomerApiError ? err : new CustomerApiError(msg, 503));
          }
        }
        return;
      }

      if (initialState.skipClientFetch && !forceRefresh) return;

      inFlightRef.current = true;
      setLoading(true);
      if (!forceRefresh) setError(null);
      try {
        const key = [...customerRequestScope(slug), 'public-studio'];
        if (forceRefresh) browserRequests.invalidate(key);
        const studioData = await browserRequests.read(key, (signal) =>
          fetchPublicStudioWithRecovery(slug, fetch, signal)
        );
        if (!mountedRef.current || seq !== epochRef.current) return;
        setError(null);
        setStudio(studioData);
        if (studioData.status === 'active' && !cached) {
          const fresh = await ensureCustomerSession(slug);
          if (mountedRef.current && seq === epochRef.current) {
            setSession(fresh);
            setIsNewSession(true);
          }
        }
      } catch (err) {
        if (!mountedRef.current || seq !== epochRef.current) return;
        setError(
          err instanceof CustomerApiError
            ? err
            : new CustomerApiError('Failed to load shop details', 500)
        );
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current && seq === epochRef.current) setLoading(false);
      }
    },
    [slug, initialStudio, initialState.skipClientFetch]
  );

  useEffect(() => {
    mountedRef.current = true;
    void loadStudio(false);
    return () => {
      mountedRef.current = false;
    };
  }, [loadStudio]);

  const retryStudioLookup = useCallback(() => {
    if (!error || !isTransientStorefrontError(error.statusCode, error.code)) return;
    void loadStudio(true);
  }, [error, loadStudio]);

  const rotateSession = useCallback(async () => {
    const seq = ++epochRef.current;
    setSession(null);
    setIsNewSession(true);
    try {
      const fresh = await rotateCustomerSession(slug);
      if (mountedRef.current && seq === epochRef.current) {
        setSession(fresh);
        setIsNewSession(true);
      }
      return fresh;
    } catch {
      return null;
    }
  }, [slug]);

  const handleSessionCreated = useCallback((fresh: CustomerSessionResponse) => {
    epochRef.current += 1;
    setSession(fresh);
    setIsNewSession(false);
  }, []);

  return {
    studio,
    session,
    isNewSession,
    loading,
    error,
    retryStudioLookup,
    rotateSession,
    handleSessionCreated,
  };
}
