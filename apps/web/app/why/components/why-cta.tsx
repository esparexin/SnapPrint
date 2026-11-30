import React from 'react';
import Link from 'next/link';

export function WhyCta() {
  return (
    <section
      style={{
        backgroundColor: '#0f172a',
        borderRadius: '16px',
        border: '1px solid #1e293b',
        padding: '40px 24px',
        textAlign: 'center',
        color: '#ffffff',
        maxWidth: '960px',
        margin: '0 auto',
      }}
    >
      <h2
        style={{
          fontSize: 'clamp(24px, 4vw, 32px)',
          fontWeight: 800,
          letterSpacing: '-0.025em',
          margin: '0 0 12px',
          color: '#f8fafc',
        }}
      >
        Upgrade Your Shop Counter Today
      </h2>
      <p
        style={{
          fontSize: '15.5px',
          lineHeight: 1.6,
          color: '#94a3b8',
          maxWidth: '560px',
          margin: '0 auto 28px',
        }}
      >
        Generate your shop counter QR code, install the lightweight Windows Print Agent, and start
        receiving queue orders directly to your printers.
      </p>

      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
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
          }}
        >
          Register Your Shop (Free)
        </Link>
        <Link
          href="/portal"
          style={{
            minHeight: '48px',
            padding: '12px 24px',
            borderRadius: '10px',
            backgroundColor: '#1e293b',
            color: '#f1f5f9',
            border: '1px solid #334155',
            fontSize: '15px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            textDecoration: 'none',
          }}
        >
          Shop Portal Login
        </Link>
      </div>
    </section>
  );
}
