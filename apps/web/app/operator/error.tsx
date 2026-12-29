'use client';

import React from 'react';
import { RouteErrorBoundary } from '../components/route-error-boundary';

export default function OperatorRouteError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorBoundary {...props} surface="operator" logLabel="Operator redirect route" />;
}
