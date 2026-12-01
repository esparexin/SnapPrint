'use client';

import React from 'react';
import styles from './home-landing.module.css';
import { AuthResponse } from '@snapprint/contracts';
import { PublicShell } from './public-shell';
import { HomeHeroSection } from './home-hero-section';
import { HomeWorkflowSection } from './home-workflow-section';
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
      <div className={styles['home-landing']}>
        <HomeHeroSection />
        <HomeWorkflowSection />
        <HomeFeaturesSection />
        <HomeCtaSection />
      </div>
    </PublicShell>
  );
}
