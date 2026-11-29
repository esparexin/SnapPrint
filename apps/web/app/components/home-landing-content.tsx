'use client';

import React from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { PublicShell } from './public-shell';
import { HomeHeroSection } from './home-hero-section';
import { HomeWorkflowSection } from './home-workflow-section';
import { HomeComparisonSection } from './home-comparison-section';
import { HomeFeaturesSection } from './home-features-section';
import { HomeCtaSection } from './home-cta-section';

export interface HomeLandingContentProps {
  auth?: AuthResponse | null;
  onLogout?: () => void;
  topNav?: Array<{
    label: string;
    href?: string;
    onClick?: () => void;
    variant?: 'text' | 'button';
  }>;
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
}

export function HomeLandingContent({ auth, onLogout }: HomeLandingContentProps) {
  return (
    <PublicShell auth={auth} onLogout={onLogout}>
      <HomeHeroSection />
      <HomeWorkflowSection />
      <HomeComparisonSection />
      <HomeFeaturesSection />
      <HomeCtaSection />
    </PublicShell>
  );
}
