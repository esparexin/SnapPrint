import React from 'react';
import { AboutView } from './components/about-view';

export const metadata = {
  title: 'About SnapPrint — Digital Xerox & Cloud Print Network',
  description:
    'Learn how SnapPrint works: zero-login counter QR document uploading, automated page-rate calculation, and zero WhatsApp privacy leaks.',
};

export default function AboutPage() {
  return <AboutView />;
}
