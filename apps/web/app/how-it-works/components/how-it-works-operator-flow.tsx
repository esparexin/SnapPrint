import React from 'react';

const operatorSteps = [
  {
    step: '01',
    title: 'Quick PC Setup',
    desc: 'Install the lightweight SnapPrint desktop app on your Windows billing computer. It automatically discovers your USB and network printers with no complicated network setup.',
  },
  {
    step: '02',
    title: 'Set Your Shop Rates',
    desc: 'Enter your custom prices for A4, single-sided, double-sided, and color prints. Customers see verified totals immediately, eliminating counter disputes and manual page counting.',
  },
  {
    step: '03',
    title: 'Direct Spooling & Clear Accounting',
    desc: 'When an order is paid, it spools directly to your connected printer. Review incoming jobs on your live screen and collect cash or online payments with confidence.',
  },
];

export function HowItWorksOperatorFlow() {
  return (
    <section id="operator-flow" style={{ maxWidth: '960px', margin: '0 auto 52px' }}>
      <div style={{ textAlign: 'center', marginBottom: '28px' }}>
        <h2
          style={{
            fontSize: 'clamp(22px, 3.5vw, 28px)',
            fontWeight: 800,
            color: '#0f172a',
            letterSpacing: '-0.025em',
            margin: '0 0 8px',
          }}
          className="mobile-section-title"
        >
          For Shop Owners &amp; Operators
        </h2>
        <p
          style={{ fontSize: '15px', color: '#64748b', margin: 0 }}
          className="mobile-section-subtitle"
        >
          Faster counter queues without pen drive malware or WhatsApp clutter.
        </p>
      </div>

      <div
        className="mobile-2col-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '20px',
        }}
      >
        {operatorSteps.map((item) => (
          <div
            key={item.step}
            className="mobile-2col-card"
            style={{
              backgroundColor: '#fafbfc',
              border: '1px solid #eef2f6',
              borderRadius: '14px',
              padding: '24px 20px',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <span
              style={{
                fontSize: '22px',
                fontWeight: 900,
                color: '#0284c7',
                marginBottom: '10px',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {item.step}
            </span>
            <h3
              style={{
                fontSize: '17px',
                fontWeight: 700,
                color: '#0f172a',
                margin: '0 0 8px',
                letterSpacing: '-0.015em',
              }}
            >
              {item.title}
            </h3>
            <p
              style={{
                fontSize: '14px',
                color: '#475569',
                lineHeight: 1.6,
                margin: 0,
              }}
            >
              {item.desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
