import React from 'react';
import { PublicShell } from './public-shell';

export interface LegalShellProps {
  badge: string;
  badgeBg?: string;
  badgeColor?: string;
  title: string;
  children: React.ReactNode;
}

export function LegalShell({
  badge,
  badgeBg = '#f0fdf4',
  badgeColor = '#166534',
  title,
  children,
}: LegalShellProps) {
  return (
    <PublicShell maxWidth="840px" padding="48px 20px 64px">
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 4px 20px -2px rgba(15, 23, 42, 0.05)',
          padding: 'clamp(24px, 5vw, 40px)',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px 12px',
            borderRadius: '99px',
            backgroundColor: badgeBg,
            color: badgeColor,
            fontSize: '12px',
            fontWeight: 700,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            marginBottom: '16px',
          }}
        >
          {badge}
        </div>
        <h1
          style={{
            fontSize: 'clamp(24px, 4vw, 36px)',
            fontWeight: 800,
            color: '#0f172a',
            letterSpacing: '-0.025em',
            margin: '0 0 24px',
            lineHeight: 1.25,
          }}
        >
          {title}
        </h1>
        {children}
      </div>
    </PublicShell>
  );
}
