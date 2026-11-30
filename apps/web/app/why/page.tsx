import React from 'react';
import type { Metadata } from 'next';
import { WhyView } from './components/why-view';

export const metadata: Metadata = {
  title: 'Why SnapPrint — Traditional Xerox vs Modern Standard',
  description:
    'Why print shop owners and customers are leaving WhatsApp chaos and pendrive malware behind for the SnapPrint modern counter standard.',
};

export default function WhyPage() {
  return <WhyView />;
}
