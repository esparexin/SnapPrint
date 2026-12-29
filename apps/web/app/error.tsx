'use client';

import React, { useEffect } from 'react';
import { resolveErrorPresentation } from '../src/error-presentation';
import { ErrorPageView } from './components/error-page-view';

export interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary({ error, reset }: RouteErrorProps) {
  useEffect(() => {
    console.error('Unhandled route error caught by error boundary:', error);
  }, [error]);

  const presentation = resolveErrorPresentation({ statusCode: 500, surface: 'public' });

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
