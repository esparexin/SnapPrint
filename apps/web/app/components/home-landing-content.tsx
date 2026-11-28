'use client';

import React from 'react';
import { getNavLinkStyle, homeLandingStyles as s } from './home-landing-styles';

export interface HomeLandingContentProps {
  topNav: Array<{
    label: string;
    href?: string;
    onClick?: () => void;
    variant?: 'text' | 'button';
  }>;
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
}

export function HomeLandingContent({
  topNav,
  onOpenPrivacy,
  onOpenTerms,
}: HomeLandingContentProps) {
  return (
    <div style={s.wrapper}>
      <header style={s.header}>
        <a href="/" style={s.logoLink}>
          <img src="/favicon.png" alt="SnapPrint" style={s.logoImg} />
          <span style={s.logoText}>SnapPrint</span>
        </a>
        <nav style={s.nav}>
          {topNav.map((link, idx) =>
            link.href ? (
              <a
                key={idx}
                href={link.href}
                onClick={link.onClick}
                style={getNavLinkStyle(link.variant === 'button')}
              >
                {link.label}
              </a>
            ) : (
              <button
                key={idx}
                type="button"
                onClick={link.onClick}
                style={{
                  ...getNavLinkStyle(false),
                  color: '#dc2626',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                {link.label}
              </button>
            )
          )}
        </nav>
      </header>

      <main style={s.main}>
        <div style={s.heroBox}>
          <span style={s.badge}>Digital Counter Xerox & Cloud Printing</span>
          <h1 style={s.heading}>Instant Local Printing Without Privacy Leaks</h1>
          <p style={s.subtitle}>
            Upload documents with automated page counts and live pricing. Print directly at your
            neighborhood print shop with zero WhatsApp sharing.
          </p>
          <div style={s.ctaGroup}>
            <a href="/portal?action=register" style={s.primaryCta}>
              Shop Operator Signup
            </a>
            <a href="/about" style={s.secondaryCta}>
              Learn More
            </a>
          </div>
        </div>

        <div style={s.grid}>
          <div style={s.card}>
            <div style={s.cardTitle}>Direct Phone Upload</div>
            <p style={s.cardDesc}>
              Scan the shop counter QR code to upload PDFs or images securely without adding the
              shopkeeper on WhatsApp.
            </p>
          </div>
          <div style={s.card}>
            <div style={s.cardTitle}>Transparent Rates</div>
            <p style={s.cardDesc}>
              Real-time calculation per sheet based on paper format (A4, Legal), B&W or color, and
              single or duplex sides.
            </p>
          </div>
          <div style={s.card}>
            <div style={s.cardTitle}>Direct Desktop Spooler</div>
            <p style={s.cardDesc}>
              Our native Windows Print Agent spools orders straight to shop printers as soon as
              payment is confirmed.
            </p>
          </div>
        </div>
      </main>

      <footer style={s.footer}>
        <div style={s.footerLinks}>
          <a href="/privacy" onClick={onOpenPrivacy} style={s.footerLink}>
            Privacy Policy
          </a>
          <a href="/terms" onClick={onOpenTerms} style={s.footerLink}>
            Terms & Conditions
          </a>
          <a href="/refunds" style={s.footerLink}>
            Refund Policy
          </a>
          <a href="/about" style={s.footerLink}>
            About Us
          </a>
        </div>
        <p style={s.copyright}>© 2026 SnapPrint. All rights reserved.</p>
      </footer>
    </div>
  );
}
