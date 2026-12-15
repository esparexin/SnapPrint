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

  useEffect(() => {
    mountedRef.current = true;
    const seq = ++epochRef.current;

    async function load() {
      const cached = getStoredCustomerSession(slug);
      if (cached && mountedRef.current && seq === epochRef.current) {
        setSession(cached);
        setIsNewSession(false);
      }

      if (initialStudio) {
        if (initialStudio.status === 'active' && !cached) {
          try {
            const fresh = await ensureCustomerSession(slug);
            if (mountedRef.current && seq === epochRef.current) {
              setSession(fresh);
              setIsNewSession(true);
            }
          } catch {
            /* ignore */
          }
        }
        return;
      }

      if (initialState.skipClientFetch) {
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const studioData = await browserRequests.read(
          [...customerRequestScope(slug), 'public-studio'],
          (signal) => fetchPublicStudioWithRecovery(slug, fetch, signal)
        );
        if (!mountedRef.current || seq !== epochRef.current) return;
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
        if (mountedRef.current && seq === epochRef.current) setLoading(false);
      }
    }

    load();
    return () => {
      mountedRef.current = false;
    };
  }, [slug, initialStudio, initialState.skipClientFetch]);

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
    rotateSession,
    handleSessionCreated,
  };
}
