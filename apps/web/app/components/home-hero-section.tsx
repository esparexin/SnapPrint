import React from 'react';
import Link from 'next/link';

export function HomeHeroSection() {
  return (
    <section
      style={{
        padding: '56px 20px 48px',
        textAlign: 'center',
        maxWidth: '920px',
        margin: '0 auto',
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 14px',
          borderRadius: '999px',
          backgroundColor: '#e0f2fe',
          color: '#0284c7',
          fontSize: '13px',
          fontWeight: 700,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          marginBottom: '20px',
        }}
      >
        <span>●</span> Ephemeral Cloud Spooling • Zero WhatsApp Leaks
      </div>

      <h1
        style={{
          fontSize: 'clamp(30px, 6vw, 54px)',
          fontWeight: 900,
          color: '#0f172a',
          lineHeight: 1.15,
          letterSpacing: '-0.035em',
          margin: '0 0 20px',
        }}
      >
        The Zero-Friction Print Network for Physical Xerox Centers
      </h1>

      <p
        style={{
          fontSize: 'clamp(16px, 2.5vw, 19px)',
          color: '#475569',
          lineHeight: 1.6,
          maxWidth: '720px',
          margin: '0 auto 32px',
        }}
      >
        Customers scan your counter QR code, configure print options with instant binding rates, and
        pay. Documents spool directly to shop printers with zero pendrives, zero cable swaps, and
        automatic 120-minute privacy purge.
      </p>

      <div
        style={{
          display: 'flex',
          gap: '14px',
          justifyContent: 'center',
          flexWrap: 'wrap',
          marginBottom: '40px',
        }}
      >
        <Link
          href="/portal?action=register"
          style={{
            minHeight: '48px',
            padding: '12px 28px',
            borderRadius: '10px',
            backgroundColor: '#0284c7',
            color: '#ffffff',
            fontSize: '15px',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            textDecoration: 'none',
            boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
          }}
        >
          Register Your Shop (Free)
        </Link>
        <Link
          href="/#workflow"
          style={{
            minHeight: '48px',
            padding: '12px 24px',
            borderRadius: '10px',
            backgroundColor: '#ffffff',
            color: '#334155',
            border: '1px solid #cbd5e1',
            fontSize: '15px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            textDecoration: 'none',
          }}
        >
          See How It Works ↓
        </Link>
      </div>

      {/* Trust guarantees badge row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          maxWidth: '820px',
          margin: '0 auto',
        }}
      >
        {[
          '120m Ephemeral Purge',
          'Zero WhatsApp Sharing',
          'Direct Windows Spooler',
          'Instant Auto-Quotation',
        ].map((text, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '10px 14px',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#334155',
            }}
          >
            <span style={{ color: '#0284c7' }}>✓</span>
            <span>{text}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
