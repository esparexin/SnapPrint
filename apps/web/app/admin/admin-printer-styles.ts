import type React from 'react';

export const adminGridStyle = (minPx: number): React.CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minPx}px), 1fr))`,
  gap: '0.625rem',
});

export const adminReportRowLineStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: '0.5rem',
  borderBottom: '1px solid #f1f5f9',
  paddingBottom: '0.25rem',
};

export const adminReportColStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.375rem',
  fontSize: '0.8125rem',
};
