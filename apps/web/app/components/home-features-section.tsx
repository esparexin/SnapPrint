import React from 'react';
import { featuresStyles as s } from './home-features-styles';

const coreFeatures = [
  {
    title: 'Native Windows Print Agent',
    desc: 'Lightweight background service connects physical USB and network printers to cloud jobs using single-use key enrollment.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    ),
  },
  {
    title: 'Custom Rate Matrices',
    desc: 'Define custom prices for A4, Legal, Letter, single or double-sided, B&W or Color. The engine auto-quotes before printing.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="4" y="2" width="16" height="20" rx="2" />
        <line x1="8" y1="6" x2="16" y2="6" />
        <line x1="16" y1="14" x2="16" y2="18" />
        <path d="M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01" />
      </svg>
    ),
  },
  {
    title: '120m Ephemeral Lifecycle',
    desc: 'All customer document uploads, converted bitmaps, and spool buffers are purged automatically 120 minutes after completion.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    title: 'Workstation Fleet Routing',
    desc: 'Route heavy black-and-white print runs to high-speed laser printers while steering photo glossies to color inkjets.',
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <polyline points="16 18 22 12 16 6" />
        <polyline points="8 6 2 12 8 18" />
      </svg>
    ),
  },
];

export function HomeFeaturesSection() {
  return (
    <section id="features" style={s.section}>
      <div style={s.container}>
        <div style={s.header}>
          <h2 style={s.title}>Engineered for Counter Speed &amp; Security</h2>
          <p style={s.subtitle}>
            Every component is built for high-throughput physical copy counters.
          </p>
        </div>

        <div style={s.grid}>
          {coreFeatures.map((f, i) => (
            <div key={i} style={s.card}>
              <div>
                <div style={s.iconBox}>{f.icon}</div>
                <h3 style={s.cardTitle}>{f.title}</h3>
                <p style={s.cardDesc}>{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
