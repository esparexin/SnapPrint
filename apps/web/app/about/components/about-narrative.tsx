import React from 'react';

export function AboutNarrative() {
  return (
    <section style={{ maxWidth: '800px', margin: '0 auto 48px' }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 12px',
          borderRadius: '999px',
          backgroundColor: '#e0f2fe',
          color: '#0284c7',
          fontSize: '12px',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          marginBottom: '16px',
        }}
      >
        <span>●</span> Our Story & Purpose
      </div>

      <h1
        style={{
          fontSize: 'clamp(28px, 5vw, 42px)',
          fontWeight: 900,
          color: '#0f172a',
          lineHeight: 1.2,
          letterSpacing: '-0.03em',
          margin: '0 0 20px',
        }}
      >
        Modernizing Physical Xerox Counters Without WhatsApp Privacy Leaks
      </h1>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          fontSize: '16px',
          color: '#334155',
          lineHeight: 1.7,
        }}
      >
        <p style={{ margin: 0 }}>
          Every day, millions of students, job applicants, and citizens visit neighborhood copy
          shops to print admit cards, government forms, contracts, and study materials. Yet the
          process has remained fundamentally broken for two decades.
        </p>
        <p style={{ margin: 0 }}>
          Customers are forced to share personal phone numbers over WhatsApp with strangers, plug
          virus-infected USB drives into shop computers, or wait in crowded queues while the
          shopkeeper manually counts pages and checks formatting.
        </p>
        <p style={{ margin: 0 }}>
          SnapPrint was created to solve this specific physical-world friction. By placing a dynamic
          QR code on the shop counter, customers instantly access a secure web storefront from their
          mobile browsers. No app downloads, no account registration, and zero WhatsApp contact
          sharing.
        </p>
      </div>
    </section>
  );
}
