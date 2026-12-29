'use client';

import React from 'react';
import Link from 'next/link';
import { PublicStudio } from '@snapprint/contracts';
import { CustomerApiError } from '../../../src/customer-client';
import { resolveErrorPresentation } from '../../../src/error-presentation';
import { ErrorPageView } from '../../components/error-page-view';

export function CustomerStudioLoading() {
  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', padding: '48px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: '18px', fontWeight: 600, color: '#334155' }}>
        Connecting to Studio...
      </div>
      <p style={{ color: '#64748b', fontSize: '14px', marginTop: '8px' }}>
        Preparing your secure, account-free photo printing session.
      </p>
    </div>
  );
}

interface CustomerStudioErrorProps {
  slug: string;
  error: CustomerApiError | null;
  onRetry?: () => void;
  retrying?: boolean;
}

export function CustomerStudioError({ slug, error, onRetry, retrying }: CustomerStudioErrorProps) {
  const presentation = resolveErrorPresentation({
    statusCode: error?.statusCode ?? 500,
    code: error?.code,
    surface: 'storefront',
    slug,
    rawMessage: error?.message,
  });
  const canRetry = Boolean(presentation.retryable && onRetry);

  return (
    <ErrorPageView
      statusLabel={presentation.statusLabel}
      title={presentation.title}
      description={presentation.description}
      contextNote={presentation.contextNote}
      illustration={presentation.illustration}
      badgeTone={presentation.badgeTone}
      primaryAction={
        canRetry
          ? {
              kind: 'button',
              label: 'Retry Connection',
              busy: retrying,
              busyLabel: 'Reconnecting...',
              onClick: onRetry!,
            }
          : { kind: 'link', label: 'Return to Home', href: '/' }
      }
      secondaryAction={canRetry ? { kind: 'link', label: 'Return to Home', href: '/' } : undefined}
    />
  );
}

export function CustomerStudioInactive({ studio }: { studio: PublicStudio }) {
  const phoneLine = studio.contactPhone ? ` Shop contact: ${studio.contactPhone}.` : '';
  return (
    <ErrorPageView
      statusLabel="Shop Offline"
      title={studio.name}
      description="This studio is currently unavailable and not accepting orders."
      contextNote={`Please contact the studio directly for assistance.${phoneLine}`}
      illustration="maintenance"
      badgeTone="warning"
      primaryAction={
        studio.contactPhone
          ? {
              kind: 'link',
              label: `Call ${studio.contactPhone}`,
              href: `tel:${studio.contactPhone}`,
            }
          : { kind: 'link', label: 'Return to Home', href: '/' }
      }
      secondaryAction={
        studio.contactPhone ? { kind: 'link', label: 'Return to Home', href: '/' } : undefined
      }
    />
  );
}

export function CustomerStudioHeader({
  studio,
}: {
  studio: { name: string; contactPhone?: string; address?: string };
}) {
  return (
    <header className="sf-header">
      <Link href="/" className="sf-brand-link" aria-label="SnapPrint Network Home">
        <img src="/favicon.png" alt="SnapPrint" className="sf-brand-logo" />
        <span className="sf-brand-name-desktop">SnapPrint Network</span>
      </Link>
      <div className="sf-studio-meta">
        <div className="sf-studio-title-row">
          <h1 className="sf-studio-name">{studio.name}</h1>
          <span className="sf-brand-pill-mobile">SnapPrint</span>
        </div>
        {studio.address && <div className="sf-studio-address">{studio.address}</div>}
        {studio.contactPhone && (
          <div className="sf-studio-contact">Shop Contact: {studio.contactPhone}</div>
        )}
      </div>
    </header>
  );
}

export function CustomerOfflineBanner() {
  return (
    <div
      role="status"
      style={{
        padding: '10px 12px',
        marginBottom: '12px',
        borderRadius: '8px',
        backgroundColor: '#fffbeb',
        border: '1px solid #fde68a',
        color: '#92400e',
        fontSize: '12.5px',
        fontWeight: 500,
      }}
    >
      This studio&apos;s printer is currently offline. You can configure documents, and ordering
      will resume once hardware is online.
    </div>
  );
}
