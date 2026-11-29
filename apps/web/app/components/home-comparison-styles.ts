import React from 'react';

export const comparisonStyles: Record<string, React.CSSProperties> = {
  section: {
    padding: '52px 20px',
    maxWidth: '1040px',
    margin: '0 auto',
  },
  header: {
    textAlign: 'center',
    maxWidth: '640px',
    margin: '0 auto 36px',
  },
  title: {
    fontSize: 'clamp(26px, 4vw, 36px)',
    fontWeight: 800,
    color: '#0f172a',
    letterSpacing: '-0.025em',
    margin: '0 0 10px',
  },
  subtitle: {
    fontSize: '15.5px',
    color: '#64748b',
    lineHeight: 1.6,
    margin: 0,
  },
  matrixContainer: {
    backgroundColor: '#ffffff',
    borderRadius: '14px',
    border: '1px solid #e2e8f0',
    overflow: 'hidden',
    boxShadow: '0 4px 6px -1px rgba(15, 23, 42, 0.04)',
  },
  matrixHeader: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    backgroundColor: '#f8fafc',
    borderBottom: '1px solid #e2e8f0',
    padding: '14px 20px',
    fontSize: '13px',
    fontWeight: 700,
  },
  headerTraditional: {
    color: '#64748b',
    letterSpacing: '0.01em',
  },
  headerModern: {
    color: '#0284c7',
    letterSpacing: '0.01em',
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    padding: '16px 20px',
    borderBottom: '1px solid #f1f5f9',
    gap: '24px',
    fontSize: '13.5px',
    lineHeight: 1.55,
  },
  traditionalCell: {
    color: '#64748b',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '8px',
  },
  modernCell: {
    color: '#1e293b',
    fontWeight: 500,
    display: 'flex',
    alignItems: 'flex-start',
    gap: '8px',
  },
  crossIcon: {
    color: '#ef4444',
    fontWeight: 800,
    flexShrink: 0,
  },
  checkIcon: {
    color: '#0284c7',
    fontWeight: 800,
    flexShrink: 0,
  },
};
