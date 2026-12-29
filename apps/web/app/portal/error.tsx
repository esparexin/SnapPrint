'use client';

import React from 'react';
import { RouteErrorBoundary } from '../components/route-error-boundary';

export default function PortalRouteError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorBoundary {...props} surface="operator" logLabel="Operator portal route" />;
}
