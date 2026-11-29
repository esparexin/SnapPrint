import React from 'react';
import Link from 'next/link';
import { ErrorFooter, ErrorHeader } from './components/error-shell.js';

const linkBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '10px 22px',
  minHeight: '44px',
  borderRadius: '8px',
  fontSize: '14px',
  textDecoration: 'none',
};

export default function NotFound() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#f8fafc',
        color: '#0f172a',
      }}
    >
      <ErrorHeader actionHref="/portal?action=register" actionText="Register Shop" />
      <main
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px 20px',
        }}
      >
        <div
          style={{
            maxWidth: '560px',
            width: '100%',
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.05)',
            padding: 'clamp(28px, 6vw, 44px) clamp(20px, 5vw, 36px)',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              padding: '4px 12px',
              borderRadius: '99px',
              backgroundColor: '#fef2f2',
              color: '#dc2626',
              fontSize: '12px',
              fontWeight: 700,
              textTransform: 'uppercase',
              marginBottom: '20px',
            }}
          >
            404 • Resource Not Found
          </div>
          <div
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '16px',
              backgroundColor: '#f0f9ff',
              border: '1px solid #bae6fd',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px',
            }}
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h1
            style={{
              fontSize: 'clamp(22px, 4.5vw, 30px)',
              fontWeight: 800,
              color: '#0f172a',
              letterSpacing: '-0.025em',
              margin: '0 0 12px',
              lineHeight: 1.25,
            }}
          >
            We couldn’t find that page
          </h1>
          <p
            style={{
              fontSize: '15px',
              color: '#64748b',
              lineHeight: 1.6,
              margin: '0 auto 28px',
              maxWidth: '480px',
            }}
          >
            The print session may have expired (files auto-purge after 120 minutes), the shop slug
            may have changed, or the URL address was mistyped.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center' }}>
            <Link
              href="/"
              style={{ ...linkBtn, backgroundColor: '#0284c7', color: '#ffffff', fontWeight: 700 }}
            >
              Return to Home
            </Link>
            <Link
              href="/portal"
              style={{
                ...linkBtn,
                backgroundColor: '#f8fafc',
                color: '#334155',
                border: '1px solid #cbd5e1',
                fontWeight: 600,
              }}
            >
              Shop Portal
            </Link>
          </div>
        </div>
      </main>
      <ErrorFooter />
    </div>
  );
}
