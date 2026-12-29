import React from 'react';
import { ErrorPageView } from '../components/error-page-view';

export const CONTACT_ADMIN_URL = 'https://www.linkedin.com/in/kalyansmv/';

export function AdminNoAdminCard() {
  return (
    <ErrorPageView
      testId="no-admin-card"
      statusLabel="403 • Access Restricted"
      title="No Admin"
      description="Please reach out to Kalyan V Medaboina for access."
      contextNote="Only active platform administrators can access this console. This is an account permission check, not a printer fault."
      illustration="restricted-access"
      badgeTone="warning"
      primaryAction={{
        kind: 'link',
        label: 'Contact Administrator ↗',
        href: CONTACT_ADMIN_URL,
        external: true,
      }}
      secondaryAction={{ kind: 'link', label: 'Return to Home', href: '/' }}
    />
  );
}
