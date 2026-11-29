import React from 'react';

const traditionalIssues = [
  'Customers must add shopkeeper on WhatsApp, leaking private phone numbers.',
  'Pendrives bring malware and shortcut viruses to the billing PC.',
  'Manual page counting causes disputes, delays, and miscalculations.',
  'Customers crowd around the operator desk watching private documents.',
  'Unpaid jobs printed and abandoned on the shop counter.',
];

const snapPrintAdvantages = [
  'Zero phone number exchange. Ephemeral 120-minute automatic file purge.',
  'Direct cloud upload with zero physical drives or cable swapping.',
  'Instant automated inspection of PDF pages, color formats, and copies.',
  'Customers wait comfortably while jobs route to dedicated printer queues.',
  'Reconciled payment before or upon spooling with full audit history.',
];

function ComparisonColumn({
  tag,
  color,
  bg,
  border,
  title,
  items,
  isCheck,
}: {
  tag: string;
  color: string;
  bg: string;
  border: string;
  title: string;
  items: string[];
  isCheck: boolean;
}) {
  return (
    <div style={{ backgroundColor: '#ffffff', border, borderRadius: '16px', padding: '28px' }}>
      <div
        style={{
          display: 'inline-block',
          fontSize: '12px',
          fontWeight: 700,
          color,
          backgroundColor: bg,
          padding: '4px 10px',
          borderRadius: '999px',
          textTransform: 'uppercase',
          marginBottom: '16px',
        }}
      >
        {tag}
      </div>
      <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 16px' }}>
        {title}
      </h3>
      <ul
        style={{
          listStyle: 'none',
          padding: 0,
          margin: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {items.map((item, idx) => (
          <li
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '14px',
              color: isCheck ? '#334155' : '#64748b',
              lineHeight: 1.5,
            }}
          >
            <span style={{ color: isCheck ? '#0284c7' : '#ef4444', fontWeight: 800 }}>
              {isCheck ? '✓' : '✕'}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HomeComparisonSection() {
  return (
    <section id="comparison" style={{ padding: '56px 20px', maxWidth: '1100px', margin: '0 auto' }}>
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
          Traditional Xerox vs. The SnapPrint Standard
        </h2>
        <p style={{ fontSize: '16px', color: '#64748b', lineHeight: 1.6, margin: 0 }}>
          Why print shop owners and customers are leaving WhatsApp chaos behind.
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '24px',
        }}
      >
        <ComparisonColumn
          tag="Traditional Xerox Counter"
          color="#b91c1c"
          bg="#fef2f2"
          border="1px solid #fee2e2"
          title="Friction, Viruses & Privacy Leaks"
          items={traditionalIssues}
          isCheck={false}
        />
        <ComparisonColumn
          tag="SnapPrint Modern Standard"
          color="#0284c7"
          bg="#e0f2fe"
          border="2px solid #0284c7"
          title="Instant, Private & Fully Automated"
          items={snapPrintAdvantages}
          isCheck={true}
        />
      </div>
    </section>
  );
}
