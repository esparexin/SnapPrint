'use client';

import React, { useEffect } from 'react';
import { type ErrorSurface, resolveErrorPresentation } from '../../src/error-presentation';
import { ErrorPageView } from './error-page-view';

export interface RouteErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
  surface?: ErrorSurface;
  logLabel?: string;
}

export function RouteErrorBoundary({
  error,
  reset,
  surface = 'public',
  logLabel = 'Unhandled route',
}: RouteErrorBoundaryProps) {
  useEffect(() => {
    console.error(`${logLabel} error caught by error boundary:`, error);
  }, [error, logLabel]);

  const presentation = resolveErrorPresentation({ statusCode: 500, surface });

  return (
    <ErrorPageView
      statusLabel={presentation.statusLabel}
      title={presentation.title}
      description={presentation.description}
      contextNote={presentation.contextNote}
      illustration={presentation.illustration}
      badgeTone={presentation.badgeTone}
      digest={error.digest}
      digestLabel="Error Reference ID"
      primaryAction={{ kind: 'button', label: 'Try Again', onClick: () => reset() }}
      secondaryAction={{ kind: 'link', label: 'Return to Home', href: '/' }}
    />
  );
}
