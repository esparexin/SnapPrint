import React from 'react';

export const publicFooterStyles: Record<string, React.CSSProperties> = {
  footer: {
    borderTop: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    color: '#475569',
  },
  footerGrid: {
    maxWidth: '1180px',
    margin: '0 auto',
    padding: '48px 20px 32px',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '32px',
  },
  footerBrandBlock: {
    maxWidth: '320px',
  },
  footerBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px',
    fontWeight: 600,
    color: '#059669',
    backgroundColor: '#ecfdf5',
    padding: '4px 10px',
    borderRadius: '999px',
  },
  footerColTitle: {
    fontSize: '14px',
    fontWeight: 700,
    color: '#0f172a',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    margin: '0 0 16px',
  },
  footerBottom: {
    borderTop: '1px solid #f1f5f9',
    padding: '20px',
    textAlign: 'center',
    fontSize: '13px',
    color: '#94a3b8',
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: '16px',
    alignItems: 'center',
  },
};
