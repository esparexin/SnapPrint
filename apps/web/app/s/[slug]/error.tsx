'use client';

import React from 'react';
import { RouteErrorBoundary } from '../../components/route-error-boundary';

export default function StorefrontRouteError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorBoundary {...props} surface="storefront" logLabel="Storefront route" />;
}
