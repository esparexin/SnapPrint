'use client';

import React, { useRef, useState } from 'react';
import { featuresStyles as s } from './home-features-styles';

const coreFeatures = [
  {
    title: 'Direct PC Printing',
    desc: 'A light app on your shop computer sends print orders directly to your printers. No manual file downloading.',
  },
  {
    title: 'Your Own Shop Prices',
    desc: 'Set your own rates for A4, single or double-sided, color, or black & white. Customers see the exact price before printing.',
  },
  {
    title: 'Automatic File Deletion',
    desc: 'All uploaded customer documents are automatically deleted after 2 hours to keep customer files completely private.',
  },
  {
    title: 'Smart Printer Routing',
    desc: 'Send large black-and-white print jobs to fast laser printers and photo jobs to color printers with one click.',
  },
];

export function HomeFeaturesSection() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;
    const card = el.firstElementChild as HTMLElement | null;
    if (!card) return;
    const cardWidth = card.offsetWidth + 16;
    const index = Math.round(el.scrollLeft / cardWidth);
    setActiveIndex(Math.max(0, Math.min(coreFeatures.length - 1, index)));
  };

  return (
    <section id="features" style={s.section}>
      <div style={s.container}>
        <div style={s.header}>
          <h2 style={s.title} className="mobile-section-title">
            Engineered for Counter Speed &amp; Security
          </h2>
          <p style={s.subtitle} className="mobile-section-subtitle">
            Every component is built for high-throughput physical copy counters.
          </p>
        </div>

        <div ref={scrollRef} onScroll={handleScroll} className="home-carousel-track">
          {coreFeatures.map((f, i) => (
            <div key={i} className="home-carousel-card" style={s.card}>
              <div>
                <h3 style={s.cardTitle}>{f.title}</h3>
                <p style={s.cardDesc}>{f.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Clean scroll progress indicator without dots or pills */}
        <div className="home-carousel-progress" aria-label="Feature progress">
          <div
            className="home-carousel-progress-bar"
            style={{ width: `${((activeIndex + 1) / coreFeatures.length) * 100}%` }}
          />
        </div>
      </div>
    </section>
  );
}
