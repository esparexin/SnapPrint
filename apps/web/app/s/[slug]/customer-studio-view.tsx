'use client';

import Link from 'next/link';
import React from 'react';
import { PublicStudio } from '@snapprint/contracts';
import {
  CustomerStudioError,
  CustomerStudioHeader,
  CustomerStudioInactive,
  CustomerStudioLoading,
} from './customer-status-views';
import { DocumentPrintWorkflow } from './document-print-workflow';
import { useCustomerStudioSession } from './use-customer-studio-session';
import { useMobileKeyboard } from '../../hooks/use-mobile-keyboard';

interface CustomerStudioViewProps {
  slug: string;
  initialStudio?: PublicStudio | null;
  initialError?: string | null;
  initialErrorStatus?: number;
  initialErrorCode?: string;
}

export function CustomerStudioView({
  slug,
  initialStudio = null,
  initialError = null,
  initialErrorStatus,
  initialErrorCode,
}: CustomerStudioViewProps) {
  const {
    studio,
    session,
    isNewSession,
    loading,
    error,
    retryStudioLookup,
    rotateSession,
    handleSessionCreated,
  } = useCustomerStudioSession(
    slug,
    initialStudio,
    initialError,
    initialErrorStatus,
    initialErrorCode
  );

  const isKeyboardOpen = useMobileKeyboard();

  if (loading && !error) return <CustomerStudioLoading />;
  if (error || !studio) {
    return (
      <CustomerStudioError
        slug={slug}
        error={error}
        onRetry={retryStudioLookup}
        retrying={loading}
      />
    );
  }
  if (studio.status !== 'active') return <CustomerStudioInactive studio={studio} />;

  return (
    <div className="sf-shell" data-keyboard-open={isKeyboardOpen ? 'true' : undefined}>
      <CustomerStudioHeader studio={studio} />

      <DocumentPrintWorkflow
        slug={slug}
        studioName={studio.name}
        contactPhone={studio.contactPhone}
        sessionId={session?.session.sessionId ?? ''}
        token={session?.token ?? ''}
        isNewSession={isNewSession}
        payment={studio.payment}
        isAcceptingOrders={studio.isAcceptingOrders !== false}
        printRates={studio.printRates}
        capabilities={studio.capabilities}
        onSessionCreated={handleSessionCreated}
        onRotateSession={rotateSession}
      />

      <footer className="sf-footer">
        <div className="sf-footer-links">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/refunds">Refunds</Link>
        </div>
        <div>
          Developed by{' '}
          <a
            href="https://www.palnadu.dev/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#0284c7', fontWeight: 600 }}
          >
            Palnadu.dev
          </a>
        </div>
      </footer>
    </div>
  );
}
