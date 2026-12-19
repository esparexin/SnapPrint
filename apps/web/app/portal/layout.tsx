import type { Metadata, Viewport } from 'next';
import React from 'react';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'SnapPrint Shop Portal',
  description: 'Operator workspace for managing print orders, counter payments, and shop printers.',
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
