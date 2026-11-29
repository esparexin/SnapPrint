import React from 'react';

const workflowSteps = [
  {
    step: '01',
    title: 'Scan Counter QR',
    badge: 'Zero App Installation',
    desc: 'Customer arrives at your counter and scans the printed shop QR. Opens an instant mobile storefront without creating an account or downloading an app.',
  },
  {
    step: '02',
    title: 'Instant Engine Inspection',
    badge: 'Dynamic Page Rates',
    desc: 'Customer uploads PDFs or photos. SnapPrint inspects page counts, detects dimensions, and calculates the exact binding quotation for B&W, Color, or Duplex.',
  },
  {
    step: '03',
    title: 'Direct Hardware Spool',
    badge: 'Windows Background Daemon',
    desc: 'Upon counter cash or UPI confirmation, our native Windows Print Agent spools jobs directly to shop hardware. No pendrive swaps, zero WhatsApp clutter.',
  },
];

export function HomeWorkflowSection() {
  return (
    <section
      id="workflow"
      style={{
        padding: '56px 20px',
        backgroundColor: '#ffffff',
        borderTop: '1px solid #e2e8f0',
        borderBottom: '1px solid #e2e8f0',
      }}
    >
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 40px' }}>
          <h2
            style={{
              fontSize: 'clamp(24px, 4vw, 36px)',
              fontWeight: 800,
              color: '#0f172a',
              letterSpacing: '-0.025em',
              margin: '0 0 12px',
            }}
          >
            How SnapPrint Works at the Counter
          </h2>
          <p style={{ fontSize: '16px', color: '#64748b', lineHeight: 1.6, margin: 0 }}>
            Designed specifically for physical copy shops, Xerox centers, and college print kiosks.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '24px',
          }}
        >
          {workflowSteps.map((s) => (
            <div
              key={s.step}
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '16px',
                padding: '28px 24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '16px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '28px',
                      fontWeight: 900,
                      color: '#0284c7',
                      letterSpacing: '-0.03em',
                    }}
                  >
                    {s.step}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#0369a1',
                      backgroundColor: '#e0f2fe',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      textTransform: 'uppercase',
                    }}
                  >
                    {s.badge}
                  </span>
                </div>
                <h3
                  style={{
                    fontSize: '19px',
                    fontWeight: 700,
                    color: '#0f172a',
                    margin: '0 0 12px',
                  }}
                >
                  {s.title}
                </h3>
                <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.6, margin: 0 }}>
                  {s.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
