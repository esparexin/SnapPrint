import React from 'react';

export function WhyHeader() {
  return (
    <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 40px' }}>
      <p
        style={{
          fontSize: '13px',
          fontWeight: 700,
          color: '#0284c7',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          margin: '0 0 12px',
        }}
      >
        Why SnapPrint
      </p>

      <h1
        style={{
          fontSize: 'clamp(28px, 5vw, 42px)',
          fontWeight: 900,
          color: '#0f172a',
          lineHeight: 1.2,
          letterSpacing: '-0.03em',
          margin: '0 0 16px',
        }}
      >
        Traditional Xerox vs. The SnapPrint Standard
      </h1>

      <p
        style={{
          fontSize: '16px',
          color: '#475569',
          lineHeight: 1.6,
          margin: 0,
        }}
      >
        Why print shop owners and customers are leaving WhatsApp chaos and USB virus risks behind.
      </p>
    </div>
  );
}
