'use client';

import React from 'react';
import { RouteErrorBoundary } from '../components/route-error-boundary';

export default function AdminRouteError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorBoundary {...props} surface="admin" logLabel="Admin portal route" />;
}
