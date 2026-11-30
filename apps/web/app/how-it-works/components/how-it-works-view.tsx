import React from 'react';
import { PublicShell } from '../../components/public-shell';
import { HowItWorksHeader } from './how-it-works-header';
import { HowItWorksCustomerFlow } from './how-it-works-customer-flow';
import { HowItWorksOperatorFlow } from './how-it-works-operator-flow';
import { HowItWorksCta } from './how-it-works-cta';

export function HowItWorksView() {
  return (
    <PublicShell maxWidth="960px" padding="48px 20px 64px">
      <HowItWorksHeader />
      <HowItWorksCustomerFlow />
      <HowItWorksOperatorFlow />
      <HowItWorksCta />
    </PublicShell>
  );
}
