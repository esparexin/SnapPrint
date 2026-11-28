import React from 'react';
import Link from 'next/link';

export function AboutHeader() {
  return (
    <header
      style={{
        borderBottom: '1px solid #e2e8f0',
        backgroundColor: '#ffffff',
        position: 'sticky',
        top: 0,
        zIndex: 30,
      }}
    >
      <div
        style={{
          maxWidth: '1100px',
          margin: '0 auto',
          padding: '0.85rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Link
          href="/"
          style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', textDecoration: 'none' }}
        >
          <img
            src="/favicon.png"
            alt="SnapPrint"
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              display: 'block',
              objectFit: 'contain',
            }}
          />
          <span
            style={{
              fontSize: '1.25rem',
              fontWeight: 800,
              color: '#0f172a',
              letterSpacing: '-0.025em',
            }}
          >
            SnapPrint
          </span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <Link
            href="/"
            style={{
              fontSize: '0.9rem',
              fontWeight: 600,
              color: '#475569',
              textDecoration: 'none',
            }}
          >
            Home
          </Link>
          <Link
            href="/?action=register"
            style={{
              padding: '0.45rem 1.1rem',
              borderRadius: '99px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              fontSize: '0.875rem',
              fontWeight: 700,
              textDecoration: 'none',
              boxShadow: '0 2px 8px rgba(2, 132, 199, 0.25)',
            }}
          >
            Register Shop
          </Link>
        </div>
      </div>
    </header>
  );
}
