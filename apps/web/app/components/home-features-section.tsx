import React from 'react';

const coreFeatures = [
  {
    title: 'Native Windows Print Agent',
    badge: 'Desktop Spooler',
    desc: 'Lightweight background service connects physical USB and network printers to cloud jobs using single-use key enrollment.',
  },
  {
    title: 'Custom Rate Matrices',
    badge: 'Zero Manual Math',
    desc: 'Define custom prices for A4, Legal, Letter, single or double-sided, B&W or Color. The engine auto-quotes before printing.',
  },
  {
    title: '120m Ephemeral Lifecycle',
    badge: 'Privacy by Default',
    desc: 'All customer document uploads, converted bitmaps, and spool buffers are purged automatically 120 minutes after completion.',
  },
  {
    title: 'Workstation Fleet Routing',
    badge: 'Multi-Printer Hub',
    desc: 'Route heavy black-and-white print runs to high-speed laser printers while steering photo glossies to color inkjets.',
  },
];

export function HomeFeaturesSection() {
  return (
    <section
      id="features"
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
            Engineered for Counter Speed & Security
          </h2>
          <p style={{ fontSize: '16px', color: '#64748b', lineHeight: 1.6, margin: 0 }}>
            Every component is built for high-throughput physical copy counters.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '20px',
          }}
        >
          {coreFeatures.map((f, i) => (
            <div
              key={i}
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div
                  style={{
                    display: 'inline-block',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#0284c7',
                    backgroundColor: '#e0f2fe',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    textTransform: 'uppercase',
                    marginBottom: '12px',
                  }}
                >
                  {f.badge}
                </div>
                <h3
                  style={{
                    fontSize: '17px',
                    fontWeight: 700,
                    color: '#0f172a',
                    margin: '0 0 10px',
                  }}
                >
                  {f.title}
                </h3>
                <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.55, margin: 0 }}>
                  {f.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
