import React from 'react';
import Link from 'next/link';
import { HomeHeroPreview } from './home-hero-preview';
import { heroStyles as s } from './home-hero-styles';

export function HomeHeroSection() {
  const proofs = [
    '120m Ephemeral Purge',
    'Zero WhatsApp Sharing',
    'Direct Windows Spooler',
    'Instant Auto-Quotation',
  ];

  return (
    <section style={s.section}>
      <div style={s.statusBadge}>
        <span style={s.dot} /> Direct Hardware Spooling • Zero WhatsApp Leaks
      </div>

      <h1 style={s.heading}>The Zero-Friction Print Network for Physical Xerox Centers</h1>

      <p style={s.subhead}>
        Customers scan your counter QR code, configure print options with instant binding rates, and
        pay. Documents spool directly to shop printers with zero pendrives, zero cable swaps, and
        automatic 120-minute privacy purge.
      </p>

      <div style={s.ctaRow}>
        <Link href="/portal?action=register" style={s.primaryBtn}>
          Register Your Shop (Free)
        </Link>
        <Link href="/#workflow" style={s.secondaryBtn}>
          See How It Works ↓
        </Link>
      </div>

      {/* Sleek inline proof strip replacing chunky boxes */}
      <div style={s.proofStrip}>
        {proofs.map((proof, idx) => (
          <React.Fragment key={proof}>
            {idx > 0 && <span style={s.proofDot}>•</span>}
            <span style={s.proofItem}>
              <span style={{ color: '#0284c7' }}>✓</span>
              {proof}
            </span>
          </React.Fragment>
        ))}
      </div>

      {/* Real product preview showing customer mobile session & Windows desktop spooler */}
      <HomeHeroPreview />
    </section>
  );
}
