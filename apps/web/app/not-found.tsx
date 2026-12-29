import React from 'react';
import { resolveErrorPresentation } from '../src/error-presentation';
import { ErrorPageView } from './components/error-page-view';

export default function NotFound() {
  const presentation = resolveErrorPresentation({ statusCode: 404, surface: 'public' });

  return (
    <ErrorPageView
      statusLabel={presentation.statusLabel}
      title={presentation.title}
      description={presentation.description}
      contextNote={presentation.contextNote}
      illustration={presentation.illustration}
      badgeTone={presentation.badgeTone}
      headerActionHref="/portal?action=register"
      headerActionText="Register Shop"
      primaryAction={{ kind: 'link', label: 'Return to Home', href: '/' }}
      secondaryAction={{ kind: 'link', label: 'Shop Portal', href: '/portal' }}
    />
  );
}
