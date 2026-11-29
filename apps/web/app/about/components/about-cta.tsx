import React from 'react';
import Link from 'next/link';

export function AboutCta() {
  return (
    <section
      style={{
        backgroundColor: '#0284c7',
        borderRadius: '20px',
        padding: '3rem 2rem',
        textAlign: 'center',
        color: '#ffffff',
        boxShadow: '0 20px 25px -5px rgba(2, 132, 199, 0.3)',
      }}
    >
      <h2 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '0 0 0.75rem' }}>
        Own a Xerox Center or Print Shop?
      </h2>
      <p
        style={{
          maxWidth: '560px',
          margin: '0 auto 1.75rem',
          fontSize: '1rem',
          color: '#e0f2fe',
          lineHeight: 1.55,
        }}
      >
        Connect your store to the SnapPrint network. Start receiving digital queue orders directly
        to your printers today.
      </p>
      <Link
        href="/portal?action=register"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '44px',
          padding: '0.75rem 2rem',
          borderRadius: '99px',
          backgroundColor: '#ffffff',
          color: '#0284c7',
          fontSize: '0.95rem',
          fontWeight: 800,
          textDecoration: 'none',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
        }}
      >
        Register Your Shop Now →
      </Link>
    </section>
  );
}
