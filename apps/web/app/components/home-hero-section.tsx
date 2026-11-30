import React from 'react';
import Link from 'next/link';
import { heroStyles as s } from './home-hero-styles';

export function HomeHeroSection() {
  const highlights = ['Zero WhatsApp Sharing', 'No Queue, Only Spooler Queue'];

  return (
    <section style={s.section}>
      <h1 style={s.heading} className="mobile-hero-title">
        Fast, Simple Printing for Local Xerox Shops
      </h1>

      <p style={s.subhead} className="mobile-hero-subhead">
        Customers scan your counter QR code with their phone, choose print options, and pay. Files
        print directly to your shop printers—no WhatsApp sharing, no pen drives, and no waiting in
        line.
      </p>

      <div style={s.ctaRow}>
        <Link href="/portal?action=register" style={s.primaryBtn}>
          Register Your Shop (Free)
        </Link>
        <Link href="/how-it-works" style={s.secondaryBtn}>
          See How It Works
        </Link>
      </div>

      {/* Clean highlights without badges, pills, boxes, symbols, or emojis */}
      <div style={s.highlights}>
        {highlights.map((item) => (
          <span key={item} style={s.highlightItem}>
            {item}
          </span>
        ))}
      </div>
    </section>
  );
}
