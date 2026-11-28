import React from 'react';
import { ErrorFooter, ErrorHeader } from './error-shell.js';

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
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#f8fafc',
        color: '#0f172a',
        fontFamily: 'var(--font-family), system-ui, sans-serif',
      }}
    >
      <ErrorHeader actionHref="/?action=register" actionText="Register Shop" />
      <main
        style={{
          flex: 1,
          maxWidth: '800px',
          width: '100%',
          margin: '0 auto',
          padding: '3rem 1.5rem 4rem',
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px -2px rgba(15, 23, 42, 0.05)',
            padding: '2.5rem 2rem',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '0.35rem 0.85rem',
              borderRadius: '99px',
              backgroundColor: badgeBg,
              color: badgeColor,
              fontSize: '0.85rem',
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              marginBottom: '1rem',
            }}
          >
            {badge}
          </div>
          <h1
            style={{
              fontSize: 'clamp(1.75rem, 3.5vw, 2.25rem)',
              fontWeight: 800,
              color: '#0f172a',
              letterSpacing: '-0.025em',
              margin: '0 0 1.5rem',
              lineHeight: 1.25,
            }}
          >
            {title}
          </h1>
          {children}
        </div>
      </main>
      <ErrorFooter />
    </div>
  );
}
