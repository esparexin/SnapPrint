import React from 'react';
import { PublicShell } from '../../components/public-shell';
import { WhyHeader } from './why-header';
import { WhyComparison } from './why-comparison';
import { WhyBenefits } from './why-benefits';
import { WhyCta } from './why-cta';

export function WhyView() {
  return (
    <PublicShell maxWidth="960px" padding="48px 20px 64px">
      <WhyHeader />
      <WhyComparison />
      <WhyBenefits />
      <WhyCta />
    </PublicShell>
  );
}
