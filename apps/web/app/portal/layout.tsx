import type { Metadata, Viewport } from 'next';
import React from 'react';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0284c7',
};

export const metadata: Metadata = {
  title: 'SnapPrint Shop Portal',
  description: 'Operator workspace for managing print orders, counter payments, and shop printers.',
  manifest: '/portal.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'SnapPrint Portal',
    statusBarStyle: 'default',
  },
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
