import React from 'react';
import type { Metadata } from 'next';
import { HowItWorksView } from './components/how-it-works-view';

export const metadata: Metadata = {
  title: 'How It Works — SnapPrint Counter Printing Standard',
  description:
    'Learn how SnapPrint enables simple, private, queue-free printing for customers and physical print shop operators.',
};

export default function HowItWorksPage() {
  return <HowItWorksView />;
}
