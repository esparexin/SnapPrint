import React from 'react';
import type { Metadata } from 'next';
import { LegalShell } from '../components/legal-shell';
import { RefundsContent } from './refunds-content';

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy — SnapPrint',
  description:
    'SnapPrint refund, cancellation, and print defect resolution policy for Pay at Counter and online payments.',
};

export default function RefundsPage() {
  return (
    <LegalShell
      badge="Customer Assurance & Dispute Resolution"
      badgeBg="#fef3c7"
      badgeColor="#92400e"
      title="Refund & Cancellation Policy"
    >
      <RefundsContent />
    </LegalShell>
  );
}
