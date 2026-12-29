'use client';

import React, { useEffect } from 'react';
import { GLOBAL_ERROR_FALLBACK_CSS } from '../src/error-global-css';
import { resolveErrorPresentation } from '../src/error-presentation';
import { ErrorPageView } from './components/error-page-view';

export interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('Fatal root layout error caught by global error boundary:', error);
  }, [error]);

  const presentation = resolveErrorPresentation({
    statusCode: 500,
    surface: 'public',
    isGlobalCrash: true,
  });

  return (
    <html lang="en">
      <head>
        <title>SnapPrint — Application Error</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{GLOBAL_ERROR_FALLBACK_CSS}</style>
      </head>
      <body className="sp-error-page">
        <ErrorPageView
          isRawHtml
          statusLabel={presentation.statusLabel}
          title={presentation.title}
          description={presentation.description}
          contextNote={presentation.contextNote}
          illustration={presentation.illustration}
          badgeTone={presentation.badgeTone}
          digest={error.digest}
          digestLabel="Diagnostic ID"
          primaryAction={{ kind: 'button', label: 'Try Again', onClick: () => reset() }}
          secondaryAction={{
            kind: 'button',
            label: 'Reload SnapPrint',
            onClick: () => {
              window.location.href = '/';
            },
          }}
        />
      </body>
    </html>
  );
}
