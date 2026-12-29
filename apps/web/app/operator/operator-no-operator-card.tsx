import React from 'react';
import { ErrorPageView } from '../components/error-page-view';

export const CONTACT_OPERATOR_URL = 'https://www.linkedin.com/in/kalyansmv/';

export function OperatorNoOperatorCard() {
  return (
    <ErrorPageView
      testId="no-operator-card"
      statusLabel="403 • Access Restricted"
      title="No Operator"
      description="Please reach out to Kalyan V Medaboina for access."
      contextNote="Only active studio owners or staff members can open the operator workspace. This is an account permission check, not a printer fault."
      illustration="restricted-access"
      badgeTone="warning"
      primaryAction={{
        kind: 'link',
        label: 'Contact Administrator ↗',
        href: CONTACT_OPERATOR_URL,
        external: true,
      }}
      secondaryAction={{ kind: 'link', label: 'Return to Home', href: '/' }}
    />
  );
}
