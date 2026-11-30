import React from 'react';

const benefits = [
  {
    num: '01',
    title: 'Zero WhatsApp Friction',
    desc: 'Customers scan a counter QR code and upload documents right from their browser. No need to share personal mobile numbers with strangers or join crowded chat groups.',
  },
  {
    num: '02',
    title: 'Safe from Pen Drive Viruses',
    desc: 'USB drives are the primary source of malware on Xerox shop PCs. SnapPrint keeps your computer completely clean with encrypted direct cloud file delivery.',
  },
  {
    num: '03',
    title: 'Accurate and Instant Billing',
    desc: 'SnapPrint automatically counts pages, detects color versus black-and-white sheets, and applies your exact shop rates before printing starts.',
  },
];

export function WhyBenefits() {
  return (
    <section id="benefits" style={{ maxWidth: '960px', margin: '0 auto 48px' }}>
      <h2
        style={{
          fontSize: 'clamp(22px, 3.5vw, 28px)',
          fontWeight: 800,
          color: '#0f172a',
          letterSpacing: '-0.025em',
          margin: '0 0 24px',
          textAlign: 'center',
        }}
        className="mobile-section-title"
      >
        Built for Modern Xerox &amp; Copy Counters
      </h2>

      <div
        className="mobile-2col-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '20px',
        }}
      >
        {benefits.map((b) => (
          <div
            key={b.num}
            className="mobile-2col-card"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '24px 20px',
            }}
          >
            <div
              style={{
                fontSize: '20px',
                fontWeight: 900,
                color: '#0284c7',
                marginBottom: '10px',
              }}
            >
              {b.num}
            </div>
            <h3
              style={{
                fontSize: '17px',
                fontWeight: 700,
                color: '#0f172a',
                margin: '0 0 8px',
              }}
            >
              {b.title}
            </h3>
            <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.6, margin: 0 }}>
              {b.desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
