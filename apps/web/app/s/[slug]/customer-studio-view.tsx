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
import { LockIcon } from './storefront-icons';
import { useCustomerStudioSession } from './use-customer-studio-session';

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
  const { studio, session, isNewSession, loading, error, rotateSession, handleSessionCreated } =
    useCustomerStudioSession(
      slug,
      initialStudio,
      initialError,
      initialErrorStatus,
      initialErrorCode
    );

  if (loading) return <CustomerStudioLoading />;
  if (error || !studio) return <CustomerStudioError slug={slug} error={error} />;
  if (studio.status !== 'active') return <CustomerStudioInactive studio={studio} />;

  return (
    <div className="sf-shell">
      <CustomerStudioHeader studio={studio} />

      {session && (
        <div className="sf-session-banner">
          <span
            style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <LockIcon size={13} />
            Private Session Active
          </span>
          <span style={{ fontWeight: 500 }}>Auto-expires after 2h</span>
        </div>
      )}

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
