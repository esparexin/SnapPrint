'use client';

import React from 'react';
import { type ErrorSurface, resolveErrorPresentation } from '../../src/error-presentation';
import { ErrorPageView } from './error-page-view';

export interface SessionErrorInfo {
  message: string;
  statusCode?: number;
  code?: string;
}

interface SessionErrorViewProps {
  sessionError: SessionErrorInfo;
  surface: ErrorSurface;
  onRetry: () => void;
  retryLabel?: string;
  embedded?: boolean;
  headingLevel?: 'h1' | 'h2';
}

export function SessionErrorView({
  sessionError,
  surface,
  onRetry,
  retryLabel = 'Retry Connection',
  embedded = false,
  headingLevel = 'h1',
}: SessionErrorViewProps) {
  const expired =
    sessionError.statusCode === 401 || sessionError.message.toLowerCase().includes('expired');
  const presentation = resolveErrorPresentation({
    statusCode: expired ? 401 : (sessionError.statusCode ?? 0),
    code: sessionError.code,
    surface,
    rawMessage: sessionError.message,
  });

  return (
    <ErrorPageView
      embedded={embedded}
      headingLevel={headingLevel}
      statusLabel={presentation.statusLabel}
      title={presentation.title}
      description={presentation.description}
      contextNote={presentation.contextNote}
      illustration={presentation.illustration}
      badgeTone={presentation.badgeTone}
      primaryAction={
        expired && surface === 'admin'
          ? { kind: 'link', label: 'Sign In Again', href: '/portal' }
          : { kind: 'button', label: retryLabel, onClick: onRetry }
      }
      secondaryAction={{ kind: 'link', label: 'Return to Home', href: '/' }}
    />
  );
}
