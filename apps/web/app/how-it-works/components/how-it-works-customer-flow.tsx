import React from 'react';

const customerSteps = [
  {
    step: '01',
    title: 'Scan Counter QR Code',
    desc: 'Point your phone camera at the QR code displayed on the shop counter. The secure web page opens instantly in your mobile browser. You do not need to install an app or register an account.',
  },
  {
    step: '02',
    title: 'Upload and Pick Print Options',
    desc: 'Upload your PDF document or images. SnapPrint automatically checks the page count. Choose color or black & white, single or double-sided, and number of copies. You see the exact total price before paying.',
  },
  {
    step: '03',
    title: 'Pay and Collect Prints',
    desc: 'Pay securely with UPI or cash at the counter. The print job sends directly to the shop printer. Your files are automatically deleted after printing, with zero phone number exchange.',
  },
];

export function HowItWorksCustomerFlow() {
  return (
    <section id="customer-flow" style={{ maxWidth: '960px', margin: '0 auto 52px' }}>
      <div style={{ textAlign: 'center', marginBottom: '28px' }}>
        <h2
          style={{
            fontSize: 'clamp(22px, 3.5vw, 28px)',
            fontWeight: 800,
            color: '#0f172a',
            letterSpacing: '-0.025em',
            margin: '0 0 8px',
          }}
          className="mobile-section-title"
        >
          For Customers at the Counter
        </h2>
        <p
          style={{ fontSize: '15px', color: '#64748b', margin: 0 }}
          className="mobile-section-subtitle"
        >
          Three simple steps from your phone to the print queue.
        </p>
      </div>

      <div
        className="mobile-2col-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '20px',
        }}
      >
        {customerSteps.map((item) => (
          <div
            key={item.step}
            className="mobile-2col-card"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '24px 20px',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <span
              style={{
                fontSize: '22px',
                fontWeight: 900,
                color: '#0284c7',
                marginBottom: '10px',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {item.step}
            </span>
            <h3
              style={{
                fontSize: '17px',
                fontWeight: 700,
                color: '#0f172a',
                margin: '0 0 8px',
                letterSpacing: '-0.015em',
              }}
            >
              {item.title}
            </h3>
            <p
              style={{
                fontSize: '14px',
                color: '#475569',
                lineHeight: 1.6,
                margin: 0,
              }}
            >
              {item.desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
