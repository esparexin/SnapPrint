import React from 'react';
import type { Metadata } from 'next';
import { LegalShell } from '../components/legal-shell';
import { TermsContent } from './terms-content';

export const metadata: Metadata = {
  title: 'Terms & Conditions — SnapPrint',
  description:
    'SnapPrint network terms of service: multi-tenant print infrastructure, dynamic page-rate binding quotations, and operator fulfillment standards.',
};

export default function TermsPage() {
  return (
    <LegalShell
      badge="Network Service Agreement"
      badgeBg="#eff6ff"
      badgeColor="#1d4ed8"
      title="Terms & Conditions"
    >
      <TermsContent />
    </LegalShell>
  );
}
