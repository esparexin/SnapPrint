import React from 'react';
import Link from 'next/link';

export function HomeCtaSection() {
  return (
    <section style={{ padding: '64px 20px', maxWidth: '1000px', margin: '0 auto' }}>
      <div
        style={{
          backgroundColor: '#0284c7',
          borderRadius: '20px',
          padding: '48px 24px',
          textAlign: 'center',
          color: '#ffffff',
          boxShadow: '0 20px 25px -5px rgba(2, 132, 199, 0.25)',
        }}
      >
        <h2
          style={{
            fontSize: 'clamp(24px, 4vw, 36px)',
            fontWeight: 800,
            letterSpacing: '-0.025em',
            margin: '0 0 16px',
            color: '#ffffff',
          }}
        >
          Ready to Modernize Your Xerox Counter?
        </h2>
        <p
          style={{
            fontSize: '16px',
            lineHeight: 1.6,
            color: '#e0f2fe',
            maxWidth: '600px',
            margin: '0 auto 32px',
          }}
        >
          Generate your shop counter QR code, install the lightweight Windows Print Agent, and start
          receiving digital queue orders directly to your printers.
        </p>

        <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link
            href="/portal?action=register"
            style={{
              minHeight: '48px',
              padding: '12px 28px',
              borderRadius: '10px',
              backgroundColor: '#ffffff',
              color: '#0284c7',
              fontSize: '15px',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              textDecoration: 'none',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
            }}
          >
            Register Your Shop (Free) →
          </Link>
          <Link
            href="/portal"
            style={{
              minHeight: '48px',
              padding: '12px 24px',
              borderRadius: '10px',
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.3)',
              fontSize: '15px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              textDecoration: 'none',
            }}
          >
            Shop Portal Login
          </Link>
        </div>
      </div>
    </section>
  );
}
