import React from 'react';
import { workflowStyles as s } from './home-workflow-styles';

const workflowSteps = [
  {
    step: '01',
    title: 'Scan Counter QR',
    tag: 'Instant Mobile Web',
    desc: 'Customer arrives at your counter and scans the printed shop QR. Opens an instant mobile storefront without creating an account or downloading an app.',
  },
  {
    step: '02',
    title: 'Instant Engine Inspection',
    tag: 'Dynamic Page Rates',
    desc: 'Customer uploads PDFs or photos. SnapPrint inspects page counts, detects dimensions, and calculates the exact binding quotation for B&W, Color, or Duplex.',
  },
  {
    step: '03',
    title: 'Direct Hardware Spool',
    tag: 'Windows Desktop Daemon',
    desc: 'Upon counter cash or UPI confirmation, our native Windows Print Agent spools jobs directly to shop hardware. No pendrive swaps, zero WhatsApp clutter.',
  },
];

export function HomeWorkflowSection() {
  return (
    <section id="workflow" style={s.section}>
      <div style={s.container}>
        <div style={s.header}>
          <h2 style={s.title}>How SnapPrint Works at the Counter</h2>
          <p style={s.subtitle}>
            Designed specifically for physical copy shops, Xerox centers, and college print kiosks.
          </p>
        </div>

        <div style={s.grid}>
          {workflowSteps.map((step) => (
            <div key={step.step} style={s.stepCard}>
              <div>
                <div style={s.stepTopRow}>
                  <span style={s.stepNumber}>{step.step}</span>
                  <span style={s.stepBadge}>• {step.tag}</span>
                </div>
                <h3 style={s.stepTitle}>{step.title}</h3>
                <p style={s.stepDesc}>{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
