import React from 'react';
import type { Metadata } from 'next';
import { LegalShell } from '../components/legal-shell';
import { PrivacyContent } from './privacy-content';

export const metadata: Metadata = {
  title: 'Privacy Policy — SnapPrint',
  description:
    'SnapPrint zero-retention privacy policy: 120-minute ephemeral document auto-expiry, encrypted direct printer spooling, and zero WhatsApp data leaks.',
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
