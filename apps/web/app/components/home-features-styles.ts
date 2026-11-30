import React from 'react';

export const featuresStyles: Record<string, React.CSSProperties> = {
  section: {
    padding: '52px 20px',
    backgroundColor: '#ffffff',
    borderTop: '1px solid #f1f5f9',
    borderBottom: '1px solid #f1f5f9',
    overflow: 'hidden',
  },
  container: {
    maxWidth: '1120px',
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
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
    gap: '20px',
  },
  card: {
    backgroundColor: '#fafbfc',
    borderRadius: '12px',
    border: '1px solid #eef2f6',
    padding: '24px 20px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: '16.5px',
    fontWeight: 700,
    color: '#0f172a',
    margin: '0 0 8px',
    letterSpacing: '-0.015em',
  },
  cardDesc: {
    fontSize: '13.5px',
    color: '#475569',
    lineHeight: 1.6,
    margin: 0,
  },
};
