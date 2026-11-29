import React from 'react';
import { PublicShell } from '../../components/public-shell';
import { AboutNarrative } from './about-narrative';
import { AboutPillars } from './about-pillars';
import { AboutCta } from './about-cta';

export function AboutView() {
  return (
    <PublicShell maxWidth="900px" padding="48px 20px 64px">
      <AboutNarrative />
      <AboutPillars />
      <AboutCta />
    </PublicShell>
  );
}
