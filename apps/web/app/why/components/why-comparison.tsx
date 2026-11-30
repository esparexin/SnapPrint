import React from 'react';

const comparisonRows = [
  {
    topic: 'Phone Numbers & WhatsApp',
    traditional:
      'Customers must add shopkeepers on WhatsApp, exposing private personal phone numbers.',
    modern: 'Zero phone number exchange. Automatic 120-minute privacy file purge after printing.',
  },
  {
    topic: 'Pen Drives & Malware',
    traditional:
      'Pen drives bring shortcut viruses and malware directly to the shop billing computer.',
    modern: 'Direct cloud upload from customer phones with zero physical drives or cable swapping.',
  },
  {
    topic: 'Page Counting & Rates',
    traditional: 'Manual page counting causes disputes, long delays, and miscalculated prices.',
    modern: 'Instant automated inspection of PDF pages, color formats, copies, and binding rates.',
  },
  {
    topic: 'Customer Privacy & Crowds',
    traditional:
      'Customers crowd around the operator desk, watching other people private documents.',
    modern: 'Customers wait comfortably while print jobs route to dedicated hardware print queues.',
  },
  {
    topic: 'Payment & Collection',
    traditional:
      'Unpaid print jobs get printed and abandoned on the shop counter, causing paper waste.',
    modern: 'Reconciled payment before or upon spooling with full audit history for shop owners.',
  },
];

export function WhyComparison() {
  return (
    <section id="comparison" style={{ maxWidth: '960px', margin: '0 auto 48px' }}>
      <div
        style={{
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          overflow: 'hidden',
          backgroundColor: '#ffffff',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.04)',
        }}
      >
        <div
          className="why-comparison-header-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            backgroundColor: '#0f172a',
            color: '#f8fafc',
            padding: '16px 24px',
            fontSize: '14px',
            fontWeight: 700,
            letterSpacing: '0.02em',
          }}
        >
          <div>Traditional Xerox Counter</div>
          <div>SnapPrint Modern Standard</div>
        </div>

        {comparisonRows.map((row, idx) => (
          <div
            key={row.topic}
            style={{
              padding: '20px 24px',
              borderBottom: idx === comparisonRows.length - 1 ? 'none' : '1px solid #f1f5f9',
              backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafbfc',
            }}
          >
            <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', margin: '0 0 12px' }}>
              {row.topic}
            </h3>
            <div
              className="why-comparison-row-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '20px',
              }}
            >
              <div>
                <p
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#991b1b',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    margin: '0 0 6px',
                  }}
                >
                  Traditional Counter
                </p>
                <p style={{ fontSize: '14px', color: '#64748b', lineHeight: 1.6, margin: 0 }}>
                  {row.traditional}
                </p>
              </div>

              <div>
                <p
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#0284c7',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    margin: '0 0 6px',
                  }}
                >
                  SnapPrint Standard
                </p>
                <p
                  style={{
                    fontSize: '14px',
                    color: '#0f172a',
                    lineHeight: 1.6,
                    margin: 0,
                    fontWeight: 500,
                  }}
                >
                  {row.modern}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
