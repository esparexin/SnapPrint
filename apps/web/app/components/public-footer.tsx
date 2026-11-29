import React from 'react';
import Link from 'next/link';
import { publicFooterStyles as s } from './public-footer-styles';

const productLinks = [
  { label: 'How It Works', href: '/#workflow' },
  { label: 'Why SnapPrint', href: '/#comparison' },
  { label: 'Register Shop (Free)', href: '/portal?action=register', highlight: true },
  { label: 'Operator Portal', href: '/portal' },
];

const companyLinks = [
  { label: 'About Us', href: '/about' },
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms & Conditions', href: '/terms' },
  { label: 'Refund Policy', href: '/refunds' },
];

export function PublicFooter() {
  return (
    <footer style={s.footer}>
      <div style={s.footerGrid}>
        <div style={s.footerBrandBlock}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
            <img
              src="/favicon.png"
              alt="SnapPrint"
              style={{ width: '28px', height: '28px', borderRadius: '6px' }}
            />
            <span style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>SnapPrint</span>
          </div>
          <p style={{ fontSize: '14px', lineHeight: 1.6, color: '#64748b', margin: '0 0 16px' }}>
            The digital counter print network for local Xerox shops, copy centers, and colleges.
            Zero WhatsApp leaks, zero driver hassles.
          </p>
          <div style={s.footerBadge}>
            <span>●</span> 120m Ephemeral Document Purge
          </div>
        </div>

        <div>
          <h4 style={s.footerColTitle}>Product</h4>
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            {productLinks.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  style={{
                    fontSize: '14px',
                    color: item.highlight ? '#0284c7' : '#64748b',
                    fontWeight: item.highlight ? 600 : 400,
                    textDecoration: 'none',
                  }}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 style={s.footerColTitle}>Company</h4>
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            {companyLinks.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  style={{ fontSize: '14px', color: '#64748b', textDecoration: 'none' }}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div style={s.footerBottom}>
        <p style={{ margin: 0 }}>
          © 2026 SnapPrint. Zero-login counter QR ordering & direct desktop spooling. All rights
          reserved.
        </p>
        <div>
          Developed by{' '}
          <a
            href="https://www.palnadu.dev"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#64748b', fontWeight: 600, textDecoration: 'none' }}
          >
            Palnadu.dev
          </a>
        </div>
      </div>
    </footer>
  );
}
