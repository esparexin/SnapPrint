'use client';

import React from 'react';
import { RouteErrorBoundary } from './components/route-error-boundary';

export interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary(props: RouteErrorProps) {
  return <RouteErrorBoundary {...props} surface="public" logLabel="Unhandled route" />;
}
