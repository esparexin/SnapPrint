import React from 'react';
import { comparisonStyles as s } from './home-comparison-styles';

const comparisonRows = [
  {
    traditional: 'Customers must add shopkeeper on WhatsApp, leaking private phone numbers.',
    modern: 'Zero phone number exchange. Ephemeral 120-minute automatic file purge.',
  },
  {
    traditional: 'Pendrives bring malware and shortcut viruses to the billing PC.',
    modern: 'Direct cloud upload with zero physical drives or cable swapping.',
  },
  {
    traditional: 'Manual page counting causes disputes, delays, and miscalculations.',
    modern: 'Instant automated inspection of PDF pages, color formats, and copies.',
  },
  {
    traditional: 'Customers crowd around the operator desk watching private documents.',
    modern: 'Customers wait comfortably while jobs route to dedicated printer queues.',
  },
  {
    traditional: 'Unpaid jobs printed and abandoned on the shop counter.',
    modern: 'Reconciled payment before or upon spooling with full audit history.',
  },
];

export function HomeComparisonSection() {
  return (
    <section id="comparison" style={s.section}>
      <div style={s.header}>
        <h2 style={s.title}>Traditional Xerox vs. The SnapPrint Standard</h2>
        <p style={s.subtitle}>
          Why print shop owners and customers are leaving WhatsApp chaos behind.
        </p>
      </div>

      <div style={s.matrixContainer}>
        <div style={s.matrixHeader}>
          <div style={s.headerTraditional}>Traditional Xerox Counter</div>
          <div style={s.headerModern}>SnapPrint Modern Standard</div>
        </div>

        {comparisonRows.map((row, idx) => (
          <div
            key={idx}
            style={{
              ...s.row,
              borderBottom: idx === comparisonRows.length - 1 ? 'none' : s.row.borderBottom,
            }}
          >
            <div style={s.traditionalCell}>
              <span style={s.crossIcon}>✕</span>
              <span>{row.traditional}</span>
            </div>
            <div style={s.modernCell}>
              <span style={s.checkIcon}>✓</span>
              <span>{row.modern}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
