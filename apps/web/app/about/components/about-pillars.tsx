import React from 'react';

const pillars = [
  {
    num: '01',
    title: 'Ephemeral Privacy by Architecture',
    subtitle: 'Zero Long-Term Storage',
    desc: 'We do not ask for customer phone numbers or logins. Uploaded PDFs, converted raster buffers, and print manifests are cryptographically isolated and automatically wiped from our object storage 120 minutes after completion.',
  },
  {
    num: '02',
    title: 'Edge-to-Cloud Hardware Spooling',
    subtitle: 'Native Windows Desktop Daemon',
    desc: 'Cloud printing usually breaks because printers need raw drivers, page geometry, and paper tray control. SnapPrint pairs physical shop hardware with a lightweight desktop daemon that spools orders straight to local print queues.',
  },
  {
    num: '03',
    title: 'Fair Economics for Local Operators',
    subtitle: 'Custom Pricing & Cash Reconciliation',
    desc: 'Every print shop operates on tight margins. Operators configure exact per-page rates for A4, Legal, B&W, and Color. SnapPrint eliminates uncollected prints and manual calculation errors with dual Cash and UPI reconciliation.',
  },
];

export function AboutPillars() {
  return (
    <section style={{ maxWidth: '800px', margin: '0 auto 48px' }}>
      <h2
        style={{
          fontSize: 'clamp(22px, 3.5vw, 28px)',
          fontWeight: 800,
          color: '#0f172a',
          letterSpacing: '-0.025em',
          margin: '0 0 24px',
        }}
        className="mobile-section-title"
      >
        Our Core Architectural Pillars
      </h2>

      <div
        className="mobile-2col-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '20px',
        }}
      >
        {pillars.map((p) => (
          <div
            key={p.num}
            className="mobile-2col-card"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '24px 20px',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.04)',
            }}
          >
            <div
              style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}
            >
              <span style={{ fontSize: '18px', fontWeight: 900, color: '#0284c7' }}>{p.num}</span>
              <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                {p.title}
              </h3>
            </div>
            <div
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: '#0284c7',
                marginBottom: '10px',
              }}
            >
              {p.subtitle}
            </div>
            <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.65, margin: 0 }}>
              {p.desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
