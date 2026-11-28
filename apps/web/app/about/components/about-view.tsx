import React from 'react';
import Link from 'next/link';
import { AboutCta } from './about-cta';
import { AboutHeader } from './about-header';
import { AboutSteps } from './about-steps';
import { AboutWhy } from './about-why';

export function AboutView() {
  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#f8fafc',
        color: '#0f172a',
        fontFamily: 'var(--font-family)',
      }}
    >
      <AboutHeader />

      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '3.5rem 1.5rem 5rem' }}>
        <section style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
          <h1
            style={{
              fontSize: 'clamp(2rem, 4vw, 3rem)',
              fontWeight: 800,
              letterSpacing: '-0.035em',
              margin: '0 0 1rem',
              lineHeight: 1.15,
              color: '#0f172a',
            }}
          >
            Digital Xerox & Cloud Print Network
          </h1>
          <p
            style={{
              maxWidth: '680px',
              margin: '0 auto',
              fontSize: '1.08rem',
              color: '#475569',
              lineHeight: 1.6,
            }}
          >
            SnapPrint connects everyday users with verified local Xerox shops and print centers —
            enabling quick, frictionless document printing with guaranteed privacy.
          </p>
        </section>

        <AboutSteps />

        <AboutWhy />

        <AboutCta />
      </main>

      <footer
        style={{
          borderTop: '1px solid #e2e8f0',
          backgroundColor: '#ffffff',
          padding: '1.5rem 1.5rem',
        }}
      >
        <div
          style={{
            maxWidth: '1100px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.85rem',
            color: '#64748b',
          }}
        >
          <span>© 2026 Palnadu.dev</span>
          <div style={{ display: 'flex', gap: '1.25rem' }}>
            <Link href="/" style={{ color: '#64748b', textDecoration: 'none' }}>
              Home
            </Link>
            <Link
              href="/?action=register"
              style={{ color: '#0284c7', fontWeight: 600, textDecoration: 'none' }}
            >
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
