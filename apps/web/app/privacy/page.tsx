import React from 'react';
import type { Metadata } from 'next';
import { LegalShell } from '../components/legal-shell';
import { PrivacyContent } from './privacy-content';

export const metadata: Metadata = {
  title: 'Privacy Policy — SnapPrint',
  description:
    'SnapPrint privacy policy: 120-minute QR upload sessions, maximum 24-hour document retention with automatic cleanup, encrypted direct printer spooling, and zero WhatsApp data leaks.',
};

export default function PrivacyPolicyPage() {
  return (
    <LegalShell
      badge="Data Trust & Privacy Guarantee"
      badgeBg="#f0fdf4"
      badgeColor="#166534"
      title="Privacy Policy"
    >
      <PrivacyContent />
    </LegalShell>
  );
}
