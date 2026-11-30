'use client';

import React, { useRef, useState } from 'react';
import { workflowStyles as s } from './home-workflow-styles';

const workflowSteps = [
  {
    step: '01',
    title: 'Scan Shop QR Code',
    desc: 'Customers scan the QR code on your shop counter with their phone. It opens immediately in their browser—no app to install and no account to create.',
  },
  {
    step: '02',
    title: 'Upload and Choose Options',
    desc: 'Customers upload their PDF or images. SnapPrint counts the pages and shows the exact price for color, black & white, or two-sided prints.',
  },
  {
    step: '03',
    title: 'Pay and Print',
    desc: 'Customers pay with UPI or cash. The print job goes directly to your shop printer—no WhatsApp messages, no shared phone numbers, and no pen drives.',
  },
];

export function HomeWorkflowSection() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;
    const card = el.firstElementChild as HTMLElement | null;
    if (!card) return;
    const cardWidth = card.offsetWidth + 16;
    const index = Math.round(el.scrollLeft / cardWidth);
    setActiveIndex(Math.max(0, Math.min(workflowSteps.length - 1, index)));
  };

  return (
    <section id="workflow" style={s.section}>
      <div style={s.container}>
        <div style={s.header}>
          <h2 style={s.title} className="mobile-section-title">
            How SnapPrint Works at the Counter
          </h2>
          <p style={s.subtitle} className="mobile-section-subtitle">
            Simple 3-step printing for Xerox shops, copy centers, and colleges.
          </p>
        </div>

        <div ref={scrollRef} onScroll={handleScroll} className="home-carousel-track">
          {workflowSteps.map((step) => (
            <div key={step.step} className="home-carousel-card" style={s.stepCard}>
              <div>
                <span style={s.stepNumber}>{step.step}</span>
                <h3 style={s.stepTitle}>{step.title}</h3>
                <p style={s.stepDesc}>{step.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Clean scroll progress indicator without dots or pills */}
        <div className="home-carousel-progress" aria-label="Step progress">
          <div
            className="home-carousel-progress-bar"
            style={{ width: `${((activeIndex + 1) / workflowSteps.length) * 100}%` }}
          />
        </div>
      </div>
    </section>
  );
}
